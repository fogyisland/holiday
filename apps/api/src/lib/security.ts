import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TokenKind } from '@holiday/shared';

export const SESSION_COOKIE_NAME = 'holiday_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/** 使用 scrypt + 随机盐生成密码哈希。 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/** 常量时间校验密码。 */
export function verifyPassword(password: string, stored: string): boolean {
  const idx = stored.indexOf(':');
  if (idx === -1) return false;
  const salt = stored.slice(0, idx);
  const expectedHex = stored.slice(idx + 1);
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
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

/** 写入会话 Cookie（HttpOnly, SameSite=Lax）。 */
export function setSessionCookie(reply: FastifyReply, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  reply.header(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
  );
}

/** 清除会话 Cookie。 */
export function clearSessionCookie(reply: FastifyReply): void {
  reply.header(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
}
