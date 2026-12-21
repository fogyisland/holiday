import type { FastifyInstance } from 'fastify';
import { lookup } from 'node:dns/promises';
import { connect as netConnect } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { isIP } from 'node:net';
import type { DataStore } from '@holiday/db';
import { checkAdminAccess, checkKeyAccess, type ApiKeyRecord } from '../lib/auth.js';

/**
 * 全站代理服务。
 *
 * ## 为什么需要它
 *
 * 采集节假日公告的服务器可能**位于境外**：从境外访问 gov.cn 常常很慢、
 * 时不时被限流甚至断连。本站部署在境内，由它代抓一次再把内容转出去，
 * 境外那侧就只需要能连到本站。
 *
 * ## 安全约束（这不是可以随便开放的开放代理）
 *
 * 1. **必须带 API Key**：代理会消耗本站的出网带宽与 IP 信誉，
 *    不该对匿名访客开放。
 * 2. **目标主机白名单**：默认只允许政府与教育域名；
 *    需要别的域名由运维显式配置 `PROXY_ALLOW_HOSTS`。
 *    白名单只接受**完整域名**并**精确匹配**。
 * 3. **拒绝内网地址**：解析目标域名后逐个检查 IP，
 *    命中回环 / 私有 / 链路本地一律拒绝——否则就是个 SSRF 放大器。
 * 4. **固定已校验的 IP**：解析一次 → 校验 → **连接就钉在那个 IP 上**。
 *    否则「解析时给公网 IP、连接时给内网 IP」的 DNS rebinding 就能绕过第 3 条。
 * 5. **限长 + 限时**：单个响应最大 8MB、整体超时 20 秒。
 */

/** 默认允许代理的目标主机。 */
const DEFAULT_ALLOWED_HOSTS = [
  'www.gov.cn',
  'gov.cn',
  'sousuo.www.gov.cn',
  'www.moe.gov.cn',
  'moe.gov.cn',
];

/** 单个响应的最大字节数。 */
const MAX_BYTES = 8 * 1024 * 1024;
/** 上游超时（毫秒）。 */
const TIMEOUT_MS = 20_000;

/**
 * 允许放进白名单的主机名形状。
 *
 * 必须是**完整域名**：若干标签 + 一个顶级域。
 * - 不含通配符（`*`）—— 通配符会让「白名单」变成「正则」，匹配逻辑就不可控了；
 * - 不含端口——端口在 URL 里，不在主机名里；
 * - 不含 IP 字面量——白名单是给域名用的，IP 直接绕过 DNS 解析那道防线。
 *
 * 顶级域要么是纯字母（`cn` / `com`），要么是 punycode（`xn--p1ai`）。
 */
const HOSTNAME_PATTERN =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:xn--[a-z0-9-]{2,59}|[a-z]{2,})$/;

/**
 * 这个主机名能不能进白名单。
 *
 * 过去白名单只校验 `min(1)`（非空），于是管理员在后台写入 `["com"]`
 * 就能让 `host.endsWith('.com')` 命中**全世界的 .com 域名**——配合
 * DNS rebinding 就是一条完整的 SSRF 链路。
 */
export function isValidAllowedHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.includes('*')) return false;
  if (isIP(normalized) !== 0) return false;
  return HOSTNAME_PATTERN.test(normalized);
}

/** 允许代理的目标主机（可由环境变量扩充）。 */
export function allowedProxyHosts(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.PROXY_ALLOW_HOSTS;
  if (!raw) return DEFAULT_ALLOWED_HOSTS;
  const list = raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    // 非法项直接丢弃：宁可少放行几个，也不能因为一个手滑的条目把网放开。
    .filter((h) => h.length > 0 && isValidAllowedHost(h));
  return list.length > 0 ? list : DEFAULT_ALLOWED_HOSTS;
}

/**
 * 这个 IP 是不是内网/保留地址？
 *
 * 命中就意味着"这个域名解析到了内网"——典型的 SSRF 特征，必须拒绝。
 */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const parts = ip.split('.').map(Number);
    const [a = 0, b = 0] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // 组播与保留
    return false;
  }
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80')) return true; // 链路本地
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // 唯一本地
  if (lower.startsWith('::ffff:')) return isPrivateAddress(lower.slice(7));
  return false;
}

/** 解析目标主机得到的 IP 列表——可注入，便于离线测试与替换解析器。 */
export type HostResolver = (host: string) => Promise<string[]>;

/** 默认解析器：系统 DNS。 */
export const dnsResolver: HostResolver = async (host) => {
  const addresses = await lookup(host, { all: true });
  return addresses.map((entry) => entry.address);
};

/**
 * 校验一个 URL 是否允许作为代理目标。
 *
 * 抽成独立函数并用于**每一跳**：先前只检查初始域名，
 * 然后用 `redirect: 'follow'`——白名单站点一次 302 就能把请求
 * 带去内网，SSRF 防护等于没有。
 *
 * 返回值里带上**已校验的 IP 列表**：调用方要拿它去固定连接，
 * 否则「解析时是公网 IP、连接时是内网 IP」的 DNS rebinding
 * 就能绕过这里的内网检查。
 */
async function checkTarget(
  url: URL,
  allowed: readonly string[],
  resolveHost: HostResolver,
): Promise<
  | { ok: true; addresses: string[] }
  | { ok: false; status: number; code: string; message: string }
> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, status: 400, code: 'INVALID_QUERY', message: '只支持 http/https 协议' };
  }
  // 用户凭据与 fragment 没有任何代理意义，还容易被误当成主机的一部分。
  if (url.username || url.password) {
    return { ok: false, status: 400, code: 'INVALID_QUERY', message: '目标 URL 不应包含用户凭据' };
  }
  const host = url.hostname.toLowerCase();
  // **精确匹配**，不做后缀匹配。
  //
  // 过去是 `host === h || host.endsWith('.' + h)`，而默认白名单里含裸域
  // `gov.cn` —— 于是任意 `*.gov.cn` 子域都被放行。配合白名单写入端
  // 只校验「非空」，管理员写一条 `com` 就能放行全世界的 .com 域名。
  //
  // 现在白名单是**逐个域名**列出来的：默认已经包含 `www.gov.cn`、
  // `sousuo.www.gov.cn` 等实际要用的主机；要加新的就显式加。
  if (!allowed.includes(host)) {
    return {
      ok: false,
      status: 403,
      code: 'HOST_NOT_ALLOWED',
      message: `目标主机不在白名单内（允许：${allowed.join('、')}）`,
    };
  }
  try {
    const addresses = await resolveHost(host);
    if (addresses.length === 0) {
      return { ok: false, status: 502, code: 'UPSTREAM_UNAVAILABLE', message: '目标域名解析失败' };
    }
    for (const address of addresses) {
      if (isPrivateAddress(address)) {
        return {
          ok: false,
          status: 403,
          code: 'HOST_NOT_ALLOWED',
          message: '目标解析到内网地址，已拒绝',
        };
      }
    }
    return { ok: true, addresses };
  } catch {
    return { ok: false, status: 502, code: 'UPSTREAM_UNAVAILABLE', message: '目标域名解析失败' };
  }
}

/**
 * 在**已校验的 IP** 上发一个 HTTP/1.1 GET。
 *
 * ## 为什么自己写这一层，而不是用 `node:https`
 *
 * 两个原因：
 *
 * 1. **DNS rebinding**：`fetch` 与 `node:https` 都会**自己再解析一次 DNS** ——
 *    「解析时给公网 IP、连接时给 127.0.0.1」的域名（TTL=0 就能做到）
 *    能把内网检查完全绕过。用裸套接字直连已校验的 IP，
 *    这条路从根上不存在。
 * 2. **实测兼容性**：`node:https` 的 `request()` 在部分站点上（gov.cn 用的 CDN）
 *    会 TLS 握手成功、但 HTTP 请求无响应（超时 + socket hang up）；
 *    而同样的目标用**裸 TLS 套接字 + 手写 HTTP** 是通的（实测 167ms 返回 200）。
 *    自己写这一层反而更可靠。
 *
 * 裸套接字还带来一个额外好处：连接**天然**固定在那个 IP 上，
 * 不存在「第二次解析」的窗口。
 */
export interface UpstreamResult {
  status: number;
  headers: Record<string, string>;
  /** 正文；超过上限时为 null。 */
  body: Buffer | null;
}

/** 走一个 HTTP/1.1 GET：解析状态行与响应头，按 Content-Length / chunked 读正文。 */
async function httpGetPinned(
  url: URL,
  address: string,
  timeoutMs: number,
): Promise<UpstreamResult> {
  const isHttps = url.protocol === 'https:';
  const port = url.port ? Number(url.port) : isHttps ? 443 : 80;
  const hostHeader = url.port ? `${url.hostname}:${url.port}` : url.hostname;

  return new Promise<UpstreamResult>((resolve, reject) => {
    const socket = isHttps
      ? tlsConnect({ host: address, port, servername: url.hostname })
      : netConnect({ host: address, port });

    const chunks: Buffer[] = [];
    let buffer = Buffer.alloc(0);
    let total = 0;
    let headParsed = false;
    let status = 0;
    let headers: Record<string, string> = {};
    let bodyMode: 'length' | 'chunked' | 'eof' = 'eof';
    let expectedLength = 0;
    let settled = false;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err);
    };
    const succeed = (result: UpstreamResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    socket.setTimeout(timeoutMs, () => fail(new Error('上游超时')));

    socket.on('error', (err: Error) => fail(err));

    socket.on('connect', () => {
      socket.write(
        `GET ${url.pathname}${url.search} HTTP/1.1\r\n` +
          `Host: ${hostHeader}\r\n` +
          'User-Agent: HolidaySite/1.0 (+https://github.com/holiday-site)\r\n' +
          'Accept: */*\r\n' +
          'Accept-Encoding: identity\r\n' +
          'Connection: close\r\n' +
          '\r\n',
      );
    });

    socket.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BYTES) {
        // 超限：直接放弃，不把超大响应读进内存。
        succeed({ status, headers, body: null });
        socket.destroy();
        return;
      }
      chunks.push(chunk);
      buffer = Buffer.concat([buffer, chunk]);

      if (!headParsed) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end === -1) return;
        headParsed = true;
        const parsed = parseHead(buffer.subarray(0, end).toString('latin1'));
        status = parsed.status;
        headers = parsed.headers;
        buffer = buffer.subarray(end + 4);

        const chunked = (headers['transfer-encoding'] ?? '').toLowerCase().includes('chunked');
        const lengthHeader = headers['content-length'];
        if (chunked) {
          bodyMode = 'chunked';
        } else if (lengthHeader !== undefined) {
          bodyMode = 'length';
          expectedLength = Number(lengthHeader);
        } else {
          bodyMode = 'eof';
        }

        // 重定向：调用方要的是 Location，不是正文。
        if (status >= 300 && status < 400 && headers.location) {
          succeed({ status, headers, body: null });
          socket.destroy();
          return;
        }
      }

      if (bodyMode === 'length') {
        if (buffer.length >= expectedLength) {
          succeed({ status, headers, body: buffer.subarray(0, expectedLength) });
          socket.destroy();
        }
        return;
      }

      if (bodyMode === 'chunked') {
        const decoded = decodeChunked(buffer);
        if (decoded !== null) {
          succeed({ status, headers, body: decoded });
          socket.destroy();
        }
        return;
      }
      // eof 模式：等 socket 结束
    });

    socket.on('close', () => {
      if (settled) return;
      if (bodyMode === 'length') {
        succeed({ status, headers, body: buffer.subarray(0, expectedLength) });
        return;
      }
      if (bodyMode === 'chunked') {
        const decoded = decodeChunked(buffer);
        succeed({ status, headers, body: decoded ?? Buffer.alloc(0) });
        return;
      }
      succeed({ status, headers, body: buffer });
    });
  });
}

/** 解析状态行与响应头。 */
function parseHead(raw: string): { status: number; headers: Record<string, string> } {
  const lines = raw.split('\r\n');
  const statusLine = lines[0] ?? '';
  const statusMatch = /^HTTP\/\d(?:\.\d)?\s+(\d{3})/.exec(statusLine);
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  }
  return { status: statusMatch ? Number(statusMatch[1]) : 502, headers };
}

/**
 * 解码 chunked 正文。
 *
 * 返回 null 表示「还没收完」，收到完整正文时返回 Buffer。
 */
function decodeChunked(buffer: Buffer): Buffer | null {
  const parts: Buffer[] = [];
  let offset = 0;
  for (;;) {
    const lineEnd = buffer.indexOf('\r\n', offset);
    if (lineEnd === -1) return null;
    const sizeLine = buffer.subarray(offset, lineEnd).toString('latin1').split(';')[0]?.trim() ?? '';
    const size = Number.parseInt(sizeLine, 16);
    if (!Number.isFinite(size)) return null;
    offset = lineEnd + 2;
    if (size === 0) {
      return Buffer.concat(parts);
    }
    if (buffer.length < offset + size + 2) return null;
    parts.push(buffer.subarray(offset, offset + size));
    offset += size + 2;
  }
}

/** 最多跟随几跳，避免重定向环。 */
const MAX_REDIRECTS = 3;

/**
 * 实际发起上游请求的函数。
 *
 * 抽成类型是为了**测试可注入桩**：安全相关的判定（白名单、内网地址、
 * 逐跳校验）在 `checkTarget` 里，与传输层无关；测试要能覆盖重定向、
 * 超时、错误响应这些分支，又不能真去连 gov.cn。
 */
export type UpstreamFetcher = (
  url: URL,
  address: string,
  timeoutMs: number,
) => Promise<UpstreamResult>;

export default async function proxyRoutes(
  app: FastifyInstance,
  opts: {
    apiKeys: ApiKeyRecord[];
    resolveHost?: HostResolver;
    /** 实际发起上游请求的函数（默认固定到已校验的 IP；测试可注入桩）。 */
    fetchUpstream?: UpstreamFetcher;
    db?: DataStore;
  },
): Promise<void> {
  const resolveHost = opts.resolveHost ?? dnsResolver;
  const fetchUpstream = opts.fetchUpstream ?? httpGetPinned;
  /** 当前生效的白名单：环境变量优先；未设时若已初始化则用系统设置里的值。 */
  const effectiveAllowedHosts = async (): Promise<string[]> => {
    if (process.env.PROXY_ALLOW_HOSTS) return allowedProxyHosts();
    if (opts.db) {
      const configured = (await opts.db.getSystemSettings()).proxyAllowHosts;
      const list = configured
        .map((h) => h.trim().toLowerCase())
        .filter((h) => h.length > 0 && isValidAllowedHost(h));
      if (list.length > 0) return list;
    }
    return allowedProxyHosts();
  };
  /**
   * 当前允许代理的目标主机。
   *
   * **需要管理员权限**（会话或 API Key）：默认那几条是公开的政府域名，
   * 但运维可能往白名单里加自己的内网主机名 —— 公开可读就等于把
   * 内部基础设施的名字送出去。它是运维端点，不是数据端点。
   */
  app.get('/api/v1/proxy/hosts', async (req, reply) => {
    if (opts.db) {
      const access = await checkAdminAccess(req, opts.db, opts.apiKeys);
      if (!access.allowed) {
        return reply.status(access.status).send({
          error: {
            code: access.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
            message: access.message,
            requestId: req.id,
          },
        });
      }
    } else {
      const access = checkKeyAccess(req, opts.apiKeys);
      if (!access.allowed) {
        return reply.status(access.status).send({
          error: {
            code: access.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
            message: access.message,
            requestId: req.id,
          },
        });
      }
    }
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { hosts: await effectiveAllowedHosts() },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get(
    '/api/v1/proxy',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const access = checkKeyAccess(req, opts.apiKeys);
      if (!access.allowed) {
        return reply.status(access.status).send({
          error: {
            code: access.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
            message: access.message,
            requestId: req.id,
          },
        });
      }

      const query = req.query as { url?: string };
      if (!query.url) {
        return reply.status(400).send({
          error: { code: 'INVALID_QUERY', message: '缺少 url 参数', requestId: req.id },
        });
      }

      let target: URL;
      try {
        target = new URL(query.url);
      } catch {
        return reply.status(400).send({
          error: { code: 'INVALID_QUERY', message: 'url 参数不是合法 URL', requestId: req.id },
        });
      }

      const allowed = await effectiveAllowedHosts();

      let current = target;
      let upstream: UpstreamResult | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        // 每一跳都重新校验：重定向目的地绝不能绕过 SSRF 检查。
        const verdict = await checkTarget(current, allowed, resolveHost);
        if (!verdict.ok) {
          return reply.status(verdict.status).send({
            error: { code: verdict.code, message: verdict.message, requestId: req.id },
          });
        }

        let response: UpstreamResult;
        try {
          // 连接**钉在已校验的 IP 上**：DNS rebinding（解析时给公网 IP、
          // 连接时给内网 IP）就绕不过内网检查了。
          response = await fetchUpstream(current, verdict.addresses[0]!, TIMEOUT_MS);
        } catch {
          return reply.status(502).send({
            error: {
              code: 'UPSTREAM_UNAVAILABLE',
              message: '上游抓取失败，请稍后重试',
              requestId: req.id,
            },
          });
        }

        const status = response.status;
        if (status >= 300 && status < 400) {
          const location = response.headers.location;
          // 没给 Location 的 3xx 无法跟随，按最终响应透传。
          if (!location) {
            upstream = response;
            break;
          }
          if (hop === MAX_REDIRECTS) {
            return reply.status(502).send({
              error: {
                code: 'UPSTREAM_UNAVAILABLE',
                message: '上游重定向次数过多，已中止',
                requestId: req.id,
              },
            });
          }
          try {
            current = new URL(location, current);
          } catch {
            // 上游给了畸形 Location（`http://[` 之类）——当上游错误处理，
            // 不能让它变成未捕获异常。
            return reply.status(502).send({
              error: {
                code: 'UPSTREAM_UNAVAILABLE',
                message: '上游重定向地址非法，已中止',
                requestId: req.id,
              },
            });
          }
          continue;
        }

        upstream = response;
        break;
      }

      if (!upstream) {
        return reply.status(502).send({
          error: {
            code: 'UPSTREAM_UNAVAILABLE',
            message: '上游未返回有效响应',
            requestId: req.id,
          },
        });
      }

      // 正文已经在 `httpGetPinned` 里按上限读好了（超限为 null）。
      const body = upstream.body;
      if (body === null) {
        return reply.status(502).send({
          error: {
            code: 'UPSTREAM_TOO_LARGE',
            message: `上游响应超过 ${MAX_BYTES / 1024 / 1024}MB，已丢弃`,
            requestId: req.id,
          },
        });
      }

      // 上游的 Content-Type **不原样反射**。
      //
      // 反射的后果是同源 XSS：白名单站点一旦返回 `text/html`，
      // 浏览器会按**本站 origin** 解析它，脚本就能读同源数据、发同源请求。
      // 代理的用途是给采集器抓文本，正文按二进制流回传不影响使用。
      // 上游原本的类型放进自定义头，需要的消费者自己取。
      reply.header('X-Proxy-Upstream-Content-Type', upstream.headers['content-type'] ?? '');
      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Disposition', 'attachment');
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('X-Proxy-Upstream-Status', String(upstream.status));
      reply.header('X-Proxy-Upstream-Url', current.href);
      // 带 Key 的响应不能进共享缓存：CDN 一旦缓存，匿名访客也能拿到同样的内容。
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(body);
    },
  );
}

