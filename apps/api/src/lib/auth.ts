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

/**
 * 各类限流桶认可哪些数据库 Token 种类。
 *
 * - `mcp`：只有 MCP 专用 Token（或通用 Token）算「带 Key」。
 *   一张只用于 MCP 的 Token 不该在 API 路由上顺带拿到高配额。
 * - `api`：只有 API Token（或通用 Token）算。
 * - `site`：页面是公开的，任何一张有效 Token 都算带 Key（页面限流很宽松）。
 */
export function tokenKindsFor(klass: 'api' | 'mcp' | 'site'): readonly TokenKind[] {
  switch (klass) {
    case 'mcp':
      return ['mcp', 'both'];
    case 'api':
      return ['api', 'both'];
    case 'site':
      return ['api', 'mcp', 'both'];
  }
}

/**
 * 凭证探测结果（缓存）。
 *
 * 缓存的是**凭证本身**，不是「算不算 keyed」——因为「算不算 keyed」取决于
 * 当前路径允许哪些 Token 种类，而同一个请求会被限流器与响应头钩子各问一次，
 * 两次的 allowedKinds 可能不同。缓存凭证、每次现算，才能避免「先算的那个
 * 把后算的那个的结果覆盖掉」。
 */
interface CredentialProbe {
  /** 原始 Token 文本（请求头或 Bearer）。 */
  raw: string | null;
  /** 是否命中环境变量 `API_KEYS`。 */
  isEnvKey: boolean;
  /** 命中的数据库 Token 记录。 */
  dbToken: { id: string; kind: TokenKind; rateLimit: number } | null;
}

const credentialCache = new WeakMap<FastifyRequest, CredentialProbe>();

/**
 * 统一的凭证识别：env API_KEYS 或数据库签发 Token 都算「带 Key」请求。
 * 结果缓存在请求对象上，避免同一请求在限流、响应头、鉴权里重复查库。
 *
 * `allowedKinds` 决定「哪些种类的数据库 Token 在这条路径上算带 Key」。
 * 它**只影响限流分桶**，不构成任何授权——真正的授权在各路由里单独判断。
 * 之所以要按路径区分：一张 `mcp` 用途的 Token 不应该顺带拿到 API 路由的
 * 高配额，反之亦然。
 */
export async function resolveCredential(
  req: FastifyRequest,
  db: DataStore,
  keys: readonly ApiKeyRecord[],
  allowedKinds: readonly TokenKind[] = ['api', 'both'],
): Promise<{ keyed: boolean; bucket: string; rateLimit: number }> {
  let probe = credentialCache.get(req);
  if (!probe) {
    const raw = readApiKey(req);
    const isEnvKey = raw !== null && keys.some((record) => record.key === raw);
    const record = raw && !isEnvKey ? await peekValidDbToken(req, db) : null;
    probe = {
      raw,
      isEnvKey,
      dbToken: record ? { id: record.id, kind: record.kind, rateLimit: record.rateLimit } : null,
    };
    credentialCache.set(req, probe);
  }

  if (probe.isEnvKey && probe.raw) {
    return { keyed: true, bucket: `key:${probe.raw}`, rateLimit: 0 };
  }
  if (probe.dbToken && allowedKinds.includes(probe.dbToken.kind)) {
    return {
      keyed: true,
      bucket: `token:${probe.dbToken.id}`,
      rateLimit: probe.dbToken.rateLimit,
    };
  }
  return { keyed: false, bucket: `ip:${req.ip}`, rateLimit: 0 };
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
