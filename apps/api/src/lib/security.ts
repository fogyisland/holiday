import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TokenKind } from '@holiday/shared';

export const SESSION_COOKIE_NAME = 'holiday_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * 异步 scrypt。
 *
 * ## 为什么必须是异步
 *
 * `scryptSync` 是**同步**的，跑在主线程上。一次密码哈希约 55ms——
 * 也就是说一次失败登录会让**整个站点**卡住 55ms（所有在途请求都等着）。
 *
 * 实测：20 个并发失败登录期间，`/api/v1/health` 的最大延迟达到 **1218ms**。
 * 登录限流是按 IP 的（30 次/分），多 IP 并发直接把这个窗口乘上去，
 * 攻击者不需要任何凭据就能让站点对所有用户不可用。
 *
 * 异步版走 libuv 线程池（默认 4 个线程），主线程不被占住。
 */
const scryptAsync = promisify(scrypt);

/** scrypt 的默认参数：N=16384, r=8, p=1（内存约 16MB/次）。 */
const SCRYPT_KEYLEN = 64;

/**
 * 同时进行的 scrypt 数量上限。
 *
 * 异步化解决了「阻塞主线程」，但没解决「内存」：每次 scrypt 占约 16MB，
 * 100 个并发请求排队就意味着 1.6GB 内存。libuv 线程池虽然只有 4 个线程，
 * 但**排队前参数已经分配好了**——所以必须自己设闸门。
 */
const MAX_CONCURRENT_SCRYPT = 4;

/**
 * 排队上限。超过就直接拒绝，而不是无限排队——
 * 无限排队等于把「慢」变成「内存爆」。
 */
const MAX_SCRYPT_QUEUE = 64;

let scryptActive = 0;
const scryptWaiters: Array<() => void> = [];

/** 释放一个名额给排队者（无排队者时空转）。 */
function releaseScryptSlot(): void {
  scryptActive -= 1;
  const next = scryptWaiters.shift();
  if (next) next();
}

/** 并发闸门：超编时排队，队列爆了直接抛错。 */
async function withScryptSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (scryptActive >= MAX_CONCURRENT_SCRYPT) {
    if (scryptWaiters.length >= MAX_SCRYPT_QUEUE) {
      throw new ScryptOverloadError();
    }
    await new Promise<void>((resolve) => scryptWaiters.push(resolve));
  }
  scryptActive += 1;
  try {
    return await fn();
  } finally {
    releaseScryptSlot();
  }
}

/** 哈希服务过载（排队超限）。调用方应返回 503。 */
export class ScryptOverloadError extends Error {
  constructor() {
    super('密码哈希服务繁忙，请稍后重试');
    this.name = 'ScryptOverloadError';
  }
}

/** 使用 scrypt + 随机盐生成密码哈希。 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const hash = await withScryptSlot(async () => {
    const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
    return derived.toString('hex');
  });
  return `${salt}:${hash}`;
}

/**
 * 常量时间校验密码。
 *
 * 用户不存在时也要跑一次等价的哈希（`dummyVerify`），否则
 * 「用户不存在」比「密码错」快 55ms——响应时间差就是用户枚举的旁路。
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const idx = stored.indexOf(':');
  if (idx === -1) return false;
  const salt = stored.slice(0, idx);
  const expectedHex = stored.slice(idx + 1);
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = await withScryptSlot(async () => {
    return (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  });
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

/**
 * 用户不存在时跑的「陪跑」哈希。
 *
 * 用一个固定的假盐跑一遍完整 scrypt，让「用户不存在」与「密码错误」
 * 花费同样的时间。
 */
export async function dummyVerify(password: string): Promise<void> {
  await withScryptSlot(async () => {
    await scryptAsync(password, 'dummy-salt-for-timing-equalization', SCRYPT_KEYLEN);
  });
}

/** 生成随机会话令牌。 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

/** 生成 API / MCP Token，返回明文、哈希与展示前缀。 */
export function generateTokenSecret(kind: TokenKind): {
  raw: string;
  hash: string;
  prefix: string;
} {
  const tag = kind === 'mcp' ? 'mcp' : 'hld';
  const body = randomBytes(24).toString('base64url');
  const raw = `${tag}_${body}`;
  return {
    raw,
    hash: hashToken(raw),
    prefix: `${raw.slice(0, 12)}…`,
  };
}

/** 计算 Token 的 SHA-256 哈希（数据库不保存明文 Token）。 */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

/** 从 Cookie 头解析会话令牌。 */
export function readSessionCookie(req: FastifyRequest): string | null {
  const header = req.headers.cookie;
  if (typeof header !== 'string' || header.length === 0) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === SESSION_COOKIE_NAME) {
      const value = part.slice(eq + 1).trim();
      if (!value) return null;
      try {
        return decodeURIComponent(value);
      } catch {
        // 畸形的百分号编码（如 `%E0%A4%A`）不应让鉴权路径抛未捕获异常变 500。
        return null;
      }
    }
  }
  return null;
}

/**
 * 写入会话 Cookie（HttpOnly, SameSite=Lax）。
 *
 * ## `Secure` 标记
 *
 * 过去是 `COOKIE_SECURE === 'true' ? '; Secure' : ''` —— 默认**不带**。
 * 而部署形态是 `:3856` 直连公网（`scripts/api.sh` 里 `HOST=0.0.0.0`），
 * 前面若没有 TLS 终止，会话 Cookie 就是明文过网。
 *
 * 现在默认**按请求协议自动判断**：
 * - `https` → 带 `Secure`；
 * - `http` → 不带（否则明文 HTTP 部署会直接登不上）。
 *
 * 反代做 TLS 终止时，开 `trustProxy` 后 `protocol` 会是 `https`，照样带 `Secure`。
 * 需要强制时用 `COOKIE_SECURE=true` / `false` 覆盖。
 */
export function setSessionCookie(reply: FastifyReply, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = shouldUseSecureCookie(reply) ? '; Secure' : '';
  reply.header(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
  );
}

/** 会话 Cookie 是否要带 `Secure`。 */
function shouldUseSecureCookie(reply: FastifyReply): boolean {
  const explicit = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  return reply.request.protocol === 'https';
}

/** 清除会话 Cookie。 */
export function clearSessionCookie(reply: FastifyReply): void {
  const secure = shouldUseSecureCookie(reply) ? '; Secure' : '';
  reply.header(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
  );
}
