import type { FastifyRequest } from 'fastify';
import type { DataStore } from '@holiday/db';
import type { PublicUser, TokenKind } from '@holiday/shared';
import { hashToken, readSessionCookie } from './security.js';

/**
 * API Key / 用户会话 / 数据库 Token 鉴权（异步，支持 MySQL / SQLite）。
 */

/** 一条 API Key。 */
export interface ApiKeyRecord {
  key: string;
}

export const RATE_LIMITS = {
  anonymous: 120,
  keyed: 600,
} as const;

/** 解析 `API_KEYS` 环境变量。 */
export function loadApiKeys(env: NodeJS.ProcessEnv = process.env): ApiKeyRecord[] {
  const raw = env.API_KEYS;
  if (!raw) return [];
  const records: ApiKeyRecord[] = [];
  for (const segment of raw.split(',')) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf(':');
    const key = (separator === -1 ? trimmed : trimmed.slice(0, separator)).trim();
    if (!key) continue;
    records.push({ key });
  }
  return records;
}

/** 从请求里读出 API Key（请求头优先，其次 Bearer 令牌）。 */
export function readApiKey(req: FastifyRequest): string | null {
  const header = req.headers['x-api-key'];
  if (typeof header === 'string' && header.trim() !== '') {
    return header.trim();
  }
  const authorization = req.headers.authorization;
  if (typeof authorization === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    const token = match?.[1]?.trim();
    if (token) return token;
  }
  return null;
}

/** 获取当前请求对应的登录用户（校验过期与禁用状态）。 */
export async function getSessionUser(req: FastifyRequest, db: DataStore): Promise<PublicUser | null> {
  const token = readSessionCookie(req);
  if (!token) return null;
  const session = await db.getSession(token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await db.deleteSession(token);
    return null;
  }
  const user = await db.getUserById(session.userId);
  if (!user || user.status !== 'active') return null;
  const { passwordHash: _ignored, ...publicUser } = user;
  void _ignored;
  return publicUser;
}

/** 判断请求是否携带有效的 env `API_KEYS`。 */
export function hasValidKey(req: FastifyRequest, keys: readonly ApiKeyRecord[]): boolean {
  const key = readApiKey(req);
  if (!key) return false;
  return keys.some((record) => record.key === key);
}

/** 只读校验数据库 Token，不更新 last_used_at（供限流器高频调用）。 */
export async function peekValidDbToken(
  req: FastifyRequest,
  db: DataStore,
  allowedKinds?: readonly TokenKind[],
) {
  const raw = readApiKey(req);
  if (!raw) return null;
  const record = await db.getApiTokenByHash(hashToken(raw));
  if (!record || record.status !== 'active') return null;
  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) return null;
  if (allowedKinds && !allowedKinds.includes(record.kind)) return null;
  return record;
}

const credentialCache = new WeakMap<
  FastifyRequest,
  { keyed: boolean; bucket: string; rateLimit: number }
>();

/**
 * 统一的凭证识别：env API_KEYS 或数据库签发 Token 都算「带 Key」请求。
 * 结果缓存在请求对象上，避免同一请求在限流、响应头、鉴权里重复查库。
 */
export async function resolveCredential(
  req: FastifyRequest,
  db: DataStore,
  keys: readonly ApiKeyRecord[],
): Promise<{ keyed: boolean; bucket: string; rateLimit: number }> {
  const cached = credentialCache.get(req);
  if (cached) return cached;
  const raw = readApiKey(req);
  if (raw) {
    const envKey = keys.find((record) => record.key === raw);
    if (envKey) {
      const result = { keyed: true, bucket: `key:${raw}`, rateLimit: 0 };
      credentialCache.set(req, result);
      return result;
    }
    const dbToken = await peekValidDbToken(req, db, ['api', 'both']);
    if (dbToken) {
      const result = {
        keyed: true,
        bucket: `token:${dbToken.id}`,
        rateLimit: dbToken.rateLimit,
      };
      credentialCache.set(req, result);
      return result;
    }
  }
  const result = { keyed: false, bucket: `ip:${req.ip}`, rateLimit: 0 };
  credentialCache.set(req, result);
  return result;
}

/** 校验请求携带的数据库签发 Token（可按 kind 限制）。 */
export async function findValidDbToken(
  req: FastifyRequest,
  db: DataStore,
  allowedKinds?: readonly TokenKind[],
) {
  const raw = readApiKey(req);
  if (!raw) return null;
  const record = await db.getApiTokenByHash(hashToken(raw));
  if (!record || record.status !== 'active') return null;
  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) return null;
  if (allowedKinds && !allowedKinds.includes(record.kind)) return null;
  await db.touchApiTokenUsed(record.id);
  return record;
}

/** 判断某个请求是否被允许访问「仅 env Key」的端点（如 /proxy）。 */
export function checkKeyAccess(
  req: FastifyRequest,
  keys: readonly ApiKeyRecord[],
): { allowed: boolean; status: number; message: string } {
  if (keys.length === 0) {
    return {
      allowed: false,
      status: 403,
      message: '该接口需要 API Key，但服务端未配置 API_KEYS，功能未开放',
    };
  }
  if (!hasValidKey(req, keys)) {
    return {
      allowed: false,
      status: 401,
      message: '缺少或无效的 API Key，请通过 X-API-Key 请求头或 Authorization: Bearer 传入',
    };
  }
  return { allowed: true, status: 200, message: '' };
}

/**
 * 后台端点鉴权：允许以下任一方式通过：
 * 1. 已登录的管理员会话（`role === 'admin'`）；
 * 2. 有效的环境变量 `API_KEYS`（向后兼容自动化运维与既有测试）。
 */
export async function checkAdminAccess(
  req: FastifyRequest,
  db: DataStore,
  keys: readonly ApiKeyRecord[],
): Promise<{ allowed: boolean; status: number; message: string; actor: PublicUser | null }> {
  const sessionUser = await getSessionUser(req, db);
  if (sessionUser) {
    if (sessionUser.role === 'admin') {
      return { allowed: true, status: 200, message: '', actor: sessionUser };
    }
    return {
      allowed: false,
      status: 403,
      message: '需要管理员权限才能访问后台',
      actor: sessionUser,
    };
  }

  if (keys.length > 0 && hasValidKey(req, keys)) {
    return { allowed: true, status: 200, message: '', actor: null };
  }

  if (keys.length === 0 && (await db.countUsers()) === 0) {
    return {
      allowed: false,
      status: 403,
      message: '该接口需要 API Key 或管理员登录，但服务端未配置 API_KEYS 且尚未初始化管理员',
      actor: null,
    };
  }

  return {
    allowed: false,
    status: 401,
    message: '请使用管理员账号登录后台，或通过 X-API-Key 请求头传入有效 Key',
    actor: null,
  };
}
