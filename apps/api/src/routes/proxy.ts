import type { FastifyInstance } from 'fastify';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { DataStore } from '@holiday/db';
import { checkKeyAccess, type ApiKeyRecord } from '../lib/auth.js';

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
 * 3. **拒绝内网地址**：解析目标域名后逐个检查 IP，
 *    命中回环 / 私有 / 链路本地一律拒绝——否则就是个 SSRF 放大器。
 * 4. **限长 + 限时**：单个响应最大 8MB、整体超时 20 秒。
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

/** 允许的目标主机（可由环境变量扩充）。 */
export function allowedProxyHosts(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.PROXY_ALLOW_HOSTS;
  if (!raw) return DEFAULT_ALLOWED_HOSTS;
  const list = raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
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
 */
async function checkTarget(
  url: URL,
  allowed: readonly string[],
  resolveHost: HostResolver,
): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, status: 400, code: 'INVALID_QUERY', message: '只支持 http/https 协议' };
  }
  // 用户凭据与 fragment 没有任何代理意义，还容易被误当成主机的一部分。
  if (url.username || url.password) {
    return { ok: false, status: 400, code: 'INVALID_QUERY', message: '目标 URL 不应包含用户凭据' };
  }
  const host = url.hostname.toLowerCase();
  if (!allowed.some((h) => host === h || host.endsWith(`.${h}`))) {
    return {
      ok: false,
      status: 403,
      code: 'HOST_NOT_ALLOWED',
      message: `目标主机不在白名单内（允许：${allowed.join('、')}）`,
    };
  }
  try {
    const addresses = await resolveHost(host);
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
  } catch {
    return { ok: false, status: 502, code: 'UPSTREAM_UNAVAILABLE', message: '目标域名解析失败' };
  }
  return { ok: true };
}

/** 最多跟随几跳，避免重定向环。 */
const MAX_REDIRECTS = 3;

export default async function proxyRoutes(
  app: FastifyInstance,
  opts: { apiKeys: ApiKeyRecord[]; resolveHost?: HostResolver; db?: DataStore },
): Promise<void> {
  const resolveHost = opts.resolveHost ?? dnsResolver;
  /** 当前生效的白名单：环境变量优先；未设时若已初始化则用系统设置里的值。 */
  const effectiveAllowedHosts = async (): Promise<string[]> => {
    if (process.env.PROXY_ALLOW_HOSTS) return allowedProxyHosts();
    if (opts.db) {
      const configured = (await opts.db.getSystemSettings()).proxyAllowHosts;
      if (configured.length > 0) return configured.map((h) => h.trim().toLowerCase()).filter(Boolean);
    }
    return allowedProxyHosts();
  };
  /**
   * 当前允许代理的目标主机。
   *
   * 公开可读：这些是公开的政府域名列表，没有敏感信息；
   * 「数据抓取设置」页面用它来核对运维配的到底允许哪些域名。
   */
  app.get('/api/v1/proxy/hosts', async () => ({
    data: { hosts: await effectiveAllowedHosts() },
    meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
  }));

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
      let upstream: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        // 每一跳都重新校验：重定向目的地绝不能绕过 SSRF 检查。
        const verdict = await checkTarget(current, allowed, resolveHost);
        if (!verdict.ok) {
          return reply.status(verdict.status).send({
            error: { code: verdict.code, message: verdict.message, requestId: req.id },
          });
        }

        let response: Response;
        try {
          response = await fetch(current.href, {
            headers: {
              'User-Agent': 'HolidaySite/1.0 (+https://github.com/holiday-site)',
              Accept: '*/*',
            },
            // 手动跟随：先检查 Location 指向哪，再决定要不要发下一次请求。
            redirect: 'manual',
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
        } catch (err) {
          return reply.status(502).send({
            error: {
              code: 'UPSTREAM_UNAVAILABLE',
              message: '上游抓取失败，请稍后重试',
              requestId: req.id,
            },
          });
        }

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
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
          // 释放重定向响应体，避免连接被挂住。
          await response.body?.cancel();
          current = new URL(location, current);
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

      let body: Buffer | null;
      try {
        body = await readCapped(upstream);
      } catch {
        // 上游流中途断开也归为上游错误，而不是未捕获的 500。
        return reply.status(502).send({
          error: {
            code: 'UPSTREAM_UNAVAILABLE',
            message: '读取上游响应时连接中断',
            requestId: req.id,
          },
        });
      }
      if (body === null) {
        return reply.status(502).send({
          error: {
            code: 'UPSTREAM_TOO_LARGE',
            message: `上游响应超过 ${MAX_BYTES / 1024 / 1024}MB，已丢弃`,
            requestId: req.id,
          },
        });
      }

      const contentType = upstream.headers.get('content-type') ?? 'application/octet-stream';
      reply.header('Content-Type', contentType);
      reply.header('X-Proxy-Upstream-Status', String(upstream.status));
      reply.header('X-Proxy-Upstream-Url', current.href);
      reply.header('Cache-Control', 'public, s-maxage=600');
      return reply.send(body);
    },
  );
}

/** 读上游响应，超过上限就返回 null。 */
async function readCapped(upstream: Response): Promise<Buffer | null> {
  const declared = Number(upstream.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_BYTES) return null;

  const chunks: Buffer[] = [];
  let total = 0;
  if (!upstream.body) return Buffer.alloc(0);
  const reader = upstream.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
