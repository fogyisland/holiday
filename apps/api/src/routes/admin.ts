import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { checkAdminAccess, type ApiKeyRecord } from '../lib/auth.js';
import { isValidAllowedHost } from './proxy.js';
import { isMysqlBackendActive } from '../lib/db.js';
import { MCP_RATE_LIMIT } from '../lib/rateLimits.js';
import { generateTokenSecret, hashPassword } from '../lib/security.js';
import { invalidateScope } from '../lib/cache.js';
import { generateDaysForYear, applyOfficialOverrides } from '@holiday/shared/holiday-rules';
import { fetchAndParseYear, discoverNotice } from '@holiday/shared/govCn';
import { parseNoticeText } from '@holiday/shared/notice';
import { extractWageBaseFromText } from '@holiday/shared';
import type { ApplicationStatus } from '@holiday/shared';
import {
  EnvConfigValidationError,
  getEnvConfigView,
  saveEnvConfigValues,
} from '../lib/envConfig.js';

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
  rateLimit: z.number().int().min(60).max(10000).optional(),
});

/**
 * 后台「用户管理」的筛选与分页参数。
 */
const userListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  role: z.enum(['user', 'admin']).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

/**
 * 后台「操作日志」的筛选与分页参数。
 */
const auditListQuery = z.object({
  action: z.string().trim().max(60).optional(),
  actor: z.string().trim().max(80).optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

const envConfigSchema = z.object({
  values: z.record(z.string(), z.string().max(2000)),
});

const settingsPatchSchema = z.object({
  siteName: z.string().trim().min(1).max(60).optional(),
  siteDescription: z.string().trim().max(240).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceNotice: z.string().trim().max(500).optional(),
  footerNote: z.string().trim().max(240).optional(),
  allowRegistration: z.boolean().optional(),
  requireTokenForMcp: z.boolean().optional(),
  anonymousRateLimit: z.number().int().min(10).max(10000).optional(),
  keyedRateLimit: z.number().int().min(10).max(100000).optional(),
  /**
   * 代理白名单。
   *
   * 每项必须是**完整域名**（标签 + 顶级域）。过去只校验「非空」，
   * 写一条 `com` 就能让白名单匹配全世界的 .com 域名 —— 白名单一旦被放大，
   * 代理就成了开放代理。
   */
  proxyAllowHosts: z.array(z.string().trim().min(1).max(253)).optional(),
  govCnEnabled: z.boolean().optional(),
  defaultYears: z.array(z.number().int().min(2000).max(2100)).optional(),
});

export default async function adminRoutes(
  app: FastifyInstance,
  opts: {
    db: DataStore;
    apiKeys: ApiKeyRecord[];
    scope: string;
    envFile?: string | null;
    envExampleFile?: string | null;
  },
): Promise<void> {
  const { db, scope } = opts;
  const envFile = opts.envFile ?? null;
  const envExampleFile = opts.envExampleFile ?? null;

  async function guard(
    req: Parameters<typeof checkAdminAccess>[0],
    reply: { status: (code: number) => { send: (body: unknown) => unknown } },
  ) {
    const access = await checkAdminAccess(req, db, opts.apiKeys);
    if (!access.allowed) {
      reply.status(access.status).send({
        error: {
          code: access.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
          message: access.message,
          requestId: req.id,
        },
      });
      return null;
    }
    return access;
  }

  app.get('/api/v1/admin/overview', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const settings = await db.getSystemSettings();
    const summaries = await db.getYearSummaries();
    const users = await db.countUsers();
    const officialYears = summaries.filter((s) => s.officialDays > 0).length;
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: {
        initialized: settings.initialized || users > 0,
        users,
        pendingApplications: await db.countPendingApplications(),
        activeTokens: await db.countActiveTokens(),
        leads: await db.countLeads(),
        totalYears: summaries.length,
        officialYears,
      },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 用户列表（支持筛选与分页）。
   *
   * 过去固定取前 200 条，然后在前端自己筛 —— 用户一多就找不到人了，
   * 而且看不到「一共多少人」。现在筛选与分页都在数据库里做，
   * 并返回 `total` 供分页器使用。
   */
  app.get('/api/v1/admin/users', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const query = req.query as Record<string, string | undefined>;
    const parsed = userListQuery.safeParse({
      q: query.q,
      role: query.role,
      status: query.status,
      limit: query.limit,
      offset: query.offset,
    });
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '查询参数无效',
          requestId: req.id,
        },
      });
    }
    const { users, total } = await db.searchUsers(parsed.data);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: users.length, total, users },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/admin/users/:id/status', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const { id } = req.params as { id: string };
    const parsed = z.object({ status: z.enum(['active', 'disabled']) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: { code: 'INVALID_BODY', message: '状态参数无效', requestId: req.id },
      });
    }
    const target = await db.getUserById(id);
    if (!target) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '用户不存在', requestId: req.id },
      });
    }
    if (access.actor && access.actor.id === id && parsed.data.status === 'disabled') {
      return reply.status(400).send({
        error: {
          code: 'CANNOT_DISABLE_SELF',
          message: '不能禁用当前登录的管理员账号',
          requestId: req.id,
        },
      });
    }
    await db.setUserStatus(id, parsed.data.status);
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'user.status',
      targetType: 'user',
      targetId: id,
      detail: `将用户 ${target.username} 状态设为 ${parsed.data.status}`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true, id, status: parsed.data.status },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 管理员**重置**某个用户的密码。
   *
   * 没有这个接口时，密码泄露的唯一出路是手工改库——而 `/init` 又是一道
   * 单向闩锁（删掉 `.env` 里的标记也解不开，数据库侧仍然锁着）。
   * 「出了事只能进数据库」不是可接受的运维姿势。
   *
   * 重置后立刻吊销该用户的全部会话：旧会话继续能用，等于没改。
   */
  app.post(
    '/api/v1/admin/users/:id/password',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const access = await guard(req, reply);
      if (!access) return;
      const { id } = req.params as { id: string };
      const parsed = z
        .object({ newPassword: z.string().min(8, '新密码至少 8 位').max(128) })
        .safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '密码参数无效',
            requestId: req.id,
          },
        });
      }
      const target = await db.getUserById(id);
      if (!target) {
        return reply.status(404).send({
          error: { code: 'NOT_FOUND', message: '用户不存在', requestId: req.id },
        });
      }

      const passwordHash = await hashPassword(parsed.data.newPassword);
      await db.setUserPassword(id, passwordHash);
      await db.deleteSessionsByUser(id);
      await db.insertAuditLog({
        id: randomUUID(),
        actorId: access.actor?.id ?? null,
        actorName: access.actor?.username ?? 'api-key',
        action: 'user.password_reset',
        targetType: 'user',
        targetId: id,
        detail: `重置用户 ${target.username} 的密码，并吊销其全部会话`,
      });
      reply.header('Cache-Control', 'no-store');
      return {
        data: { ok: true, id, sessionsRevoked: true },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  /** 吊销某个用户的全部会话（发现被盗、离职、怀疑泄露时用）。 */
  app.post('/api/v1/admin/users/:id/sessions/revoke', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const { id } = req.params as { id: string };
    const target = await db.getUserById(id);
    if (!target) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '用户不存在', requestId: req.id },
      });
    }
    await db.deleteSessionsByUser(id);
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'user.sessions_revoked',
      targetType: 'user',
      targetId: id,
      detail: `吊销用户 ${target.username} 的全部会话`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true, id },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/admin/users/:id/role', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const { id } = req.params as { id: string };
    const parsed = z.object({ role: z.enum(['user', 'admin']) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: { code: 'INVALID_BODY', message: '角色参数无效', requestId: req.id },
      });
    }
    const target = await db.getUserById(id);
    if (!target) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '用户不存在', requestId: req.id },
      });
    }
    if (access.actor && access.actor.id === id && parsed.data.role !== 'admin') {
      return reply.status(400).send({
        error: {
          code: 'CANNOT_DEMOTE_SELF',
          message: '不能取消自己的管理员权限',
          requestId: req.id,
        },
      });
    }
    await db.setUserRole(id, parsed.data.role);
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'user.role',
      targetType: 'user',
      targetId: id,
      detail: `将用户 ${target.username} 角色设为 ${parsed.data.role}`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true, id, role: parsed.data.role },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/admin/applications', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const query = req.query as { status?: string };
    const allowed: ApplicationStatus[] = ['pending', 'approved', 'rejected', 'revoked'];
    const filter =
      query.status && allowed.includes(query.status as ApplicationStatus)
        ? (query.status as ApplicationStatus)
        : undefined;
    const applications = await db.listApplications(filter, 200);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: applications.length, applications },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/admin/applications/:id/review', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const { id } = req.params as { id: string };
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const existing = await db.getTokenApplicationById(id);
    if (!existing) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '申请记录不存在', requestId: req.id },
      });
    }
    if (existing.status !== 'pending') {
      return reply.status(409).send({
        error: { code: 'ALREADY_REVIEWED', message: '该申请已处理，不可重复审批', requestId: req.id },
      });
    }

    const reviewer = access.actor?.username ?? 'api-key';
    const nextStatus: ApplicationStatus = parsed.data.action === 'approve' ? 'approved' : 'rejected';
    const updated = await db.reviewTokenApplication({
      id,
      status: nextStatus,
      reviewNote: parsed.data.note ?? null,
      reviewedBy: reviewer,
    });

    let issuedToken: {
      id: string;
      prefix: string;
      secret: string;
      kind: string;
      rateLimit: number;
    } | null = null;
    if (parsed.data.action === 'approve') {
      const secret = generateTokenSecret(existing.kind);
      const rateLimit = parsed.data.rateLimit ?? existing.requestedRateLimit;
      const tokenInfo = await db.createApiToken({
        id: randomUUID(),
        tokenHash: secret.hash,
        tokenPrefix: secret.prefix,
        userId: existing.userId,
        applicationId: existing.id,
        kind: existing.kind,
        name: existing.name,
        rateLimit,
        expiresAt: null,
      });
      issuedToken = {
        id: tokenInfo.id,
        prefix: tokenInfo.tokenPrefix,
        secret: secret.raw,
        kind: tokenInfo.kind,
        rateLimit: tokenInfo.rateLimit,
      };
    }

    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: reviewer,
      action: `application.${parsed.data.action}`,
      targetType: 'token_application',
      targetId: id,
      detail: `${parsed.data.action === 'approve' ? '通过' : '驳回'} ${
        existing.username ?? existing.userId
      } 的 ${existing.kind.toUpperCase()} 申请「${existing.name}」`,
    });

    reply.header('Cache-Control', 'no-store');
    return {
      data: { application: updated, issuedToken },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/admin/tokens', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const tokens = await db.listAllTokens(200);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: tokens.length, tokens },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/admin/tokens/:id/revoke', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const { id } = req.params as { id: string };
    const existing = await db.getApiTokenById(id);
    if (!existing) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: 'Token 不存在', requestId: req.id },
      });
    }
    await db.revokeApiToken(id);
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'token.revoke',
      targetType: 'api_token',
      targetId: id,
      detail: `吊销 Token「${existing.name}」（${existing.tokenPrefix}）`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true, id },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/admin/settings', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const settings = await db.getSystemSettings();
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { settings },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/admin/settings', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const parsed = settingsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '设置参数无效',
          requestId: req.id,
        },
      });
    }
    // 代理白名单逐项校验主机名形状：通配符 / IP / 非域名一律拒绝。
    // 白名单是代理唯一的入口闸门，放进来一个 `com` 就等于开放代理。
    const badHosts = (parsed.data.proxyAllowHosts ?? []).filter((h) => !isValidAllowedHost(h));
    if (badHosts.length > 0) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: `代理白名单含有非法主机名：${badHosts.join('、')}。只接受完整域名（如 www.gov.cn），不接受通配符、IP 或裸顶级域。`,
          requestId: req.id,
        },
      });
    }
    const updated = await db.saveSystemSettings(parsed.data, access.actor?.id ?? 'api-key');
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'settings.update',
      targetType: 'system',
      targetId: 'settings',
      // 白名单的**值**也要进审计：它决定了代理能访问哪些主机，
      // 只记字段名等于没记。
      detail: `更新系统设置字段：${Object.keys(parsed.data)
        .map((k) =>
          k === 'proxyAllowHosts'
            ? `proxyAllowHosts=[${(parsed.data.proxyAllowHosts ?? []).join(', ')}]`
            : k,
        )
        .join(', ')}`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { settings: updated },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 操作日志（支持筛选与分页）。
   *
   * 过去只给最近 100 条，出事之后要「按动作、按操作人、按时间段」查，
   * 只能自己导出去翻。现在筛选在数据库里做，并返回 `total`。
   */
  app.get('/api/v1/admin/audit-logs', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const query = req.query as Record<string, string | undefined>;
    const parsed = auditListQuery.safeParse({
      action: query.action,
      actor: query.actor,
      from: query.from,
      to: query.to,
      limit: query.limit,
      offset: query.offset,
    });
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '查询参数无效',
          requestId: req.id,
        },
      });
    }
    const { logs, total } = await db.searchAuditLogs(parsed.data);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: logs.length, total, logs },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 活跃会话列表（后台「会话管理」）。
   *
   * 会话令牌在库里存的是哈希，这里也只给出哈希前缀 ——
   * 管理员需要的是「谁在哪台设备上登录着」，不是令牌本身。
   */
  app.get('/api/v1/admin/sessions', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const sessions = await db.listActiveSessions();
    const now = Date.now();
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: {
        count: sessions.length,
        sessions: sessions.map((s) => ({
          ...s,
          expired: new Date(s.expiresAt).getTime() <= now,
        })),
      },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /** 吊销会话：给 userId 吊销该用户全部，给 sessionId 吊销单个。 */
  app.post('/api/v1/admin/sessions/revoke', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const parsed = z
      .object({
        userId: z.string().trim().min(1).max(64).optional(),
        sessionId: z.string().trim().min(1).max(64).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success || (!parsed.data.userId && !parsed.data.sessionId)) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: '需要提供 userId 或 sessionId',
          requestId: req.id,
        },
      });
    }
    if (parsed.data.userId) {
      await db.deleteSessionsByUser(parsed.data.userId);
    }
    if (parsed.data.sessionId) {
      // 单个会话按哈希前缀删除：库里存的是 sha256，前缀足够定位且不泄露令牌。
      await db.deleteSessionsByPrefix(parsed.data.sessionId);
    }
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'session.revoke',
      targetType: 'session',
      targetId: parsed.data.sessionId ?? parsed.data.userId ?? '',
      detail: '吊销会话',
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /** 清理过期会话（会话表会随登录次数无限增长）。 */
  app.post('/api/v1/admin/system/purge-sessions', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    await db.purgeExpiredSessions();
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'system.purge_sessions',
      targetType: 'system',
      targetId: 'sessions',
      detail: '清理过期会话',
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 系统信息（版本、运行时长、内存、数据库后端等）。
   *
   * 只暴露**不含密钥**的摘要 —— MYSQL_URL 里的密码绝不能出现在响应里。
   */
  app.get('/api/v1/admin/system-info', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const memory = process.memoryUsage();
    const settings = await db.getSystemSettings();
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: {
        version: process.env.npm_package_version ?? '1.0.0',
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        memory: {
          rssMb: Math.round(memory.rss / 1024 / 1024),
          heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
          heapTotalMb: Math.round(memory.heapTotal / 1024 / 1024),
        },
        database: {
          backend: isMysqlBackendActive() ? 'mysql' : 'sqlite',
          users: await db.countUsers(),
        },
        limits: {
          anonymousRateLimit: settings.anonymousRateLimit,
          keyedRateLimit: settings.keyedRateLimit,
          mcpRateLimit: MCP_RATE_LIMIT,
        },
        features: {
          allowRegistration: settings.allowRegistration,
          requireTokenForMcp: settings.requireTokenForMcp,
          maintenanceMode: settings.maintenanceMode,
          govCnEnabled: settings.govCnEnabled,
        },
        env: {
          port: process.env.PORT ?? null,
          host: process.env.HOST ?? null,
          trustProxy: process.env.TRUST_PROXY ?? null,
          apiKeysConfigured: (process.env.API_KEYS ?? '').length > 0,
          cookieSecure: process.env.COOKIE_SECURE ?? 'auto',
          siteUrl: process.env.SITE_URL ?? null,
        },
      },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 环境配置（按 `.env.example` 模板管理根目录 `.env`）。
   *
   * - GET 返回模板中声明的配置项；密钥字段只返回是否已配置，不回显明文。
   * - PUT 保存后按 `.env.example` 模板重新生成 `.env`，需要重启服务生效。
   */
  app.get('/api/v1/admin/env-config', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    if (!envFile) {
      return reply.status(503).send({
        error: {
          code: 'ENV_FILE_DISABLED',
          message: '当前运行模式未启用 .env 文件管理',
          requestId: req.id,
        },
      });
    }
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: getEnvConfigView(envFile, envExampleFile),
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.put('/api/v1/admin/env-config', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    if (!envFile) {
      return reply.status(503).send({
        error: {
          code: 'ENV_FILE_DISABLED',
          message: '当前运行模式未启用 .env 文件管理',
          requestId: req.id,
        },
      });
    }
    const parsed = envConfigSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    try {
      const result = saveEnvConfigValues(envFile, envExampleFile, parsed.data.values);
      await db.insertAuditLog({
        id: randomUUID(),
        actorId: access.actor?.id ?? null,
        actorName: access.actor?.username ?? 'api-key',
        action: 'system.env.update',
        targetType: 'system',
        targetId: 'env',
        detail: `按 .env.example 模板更新 .env：${
          result.changedKeys.length > 0 ? result.changedKeys.join('、') : '无变更'
        }`,
      });
      reply.header('Cache-Control', 'private, no-store');
      return {
        data: {
          ...result,
          message: '已按 .env.example 模板写入 .env（旧文件备份为 .env.bak），重启服务后生效',
        },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    } catch (err) {
      if (err instanceof EnvConfigValidationError) {
        return reply.status(400).send({
          error: { code: 'INVALID_BODY', message: err.message, requestId: req.id },
        });
      }
      req.log.error({ err }, '写入 .env 失败');
      return reply.status(500).send({
        error: {
          code: 'ENV_WRITE_FAILED',
          message: '写入 .env 失败，请检查服务端文件权限与服务端日志',
          requestId: req.id,
        },
      });
    }
  });

  app.post('/api/v1/admin/pension-bases', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const parsed = z
      .object({
        regionCode: z.string().trim().min(2).max(16),
        regionName: z.string().trim().min(2).max(40),
        year: z.number().int().min(2000).max(2100),
        wageBase: z.number().min(1000).max(100_000),
        transitionCoeff: z.number().min(0.005).max(0.03).default(0.01),
        source: z.enum(['official', 'reference', 'manual']).default('manual'),
        sourceUrl: z.string().trim().url().nullable().optional(),
        note: z.string().trim().max(300).nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '计发基数参数无效',
          requestId: req.id,
        },
      });
    }
    const saved = await db.upsertPensionBase({
      ...parsed.data,
      sourceUrl: parsed.data.sourceUrl ?? null,
      note: parsed.data.note ?? null,
    });
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'pension_base.upsert',
      targetType: 'pension_base',
      targetId: saved.regionCode,
      detail: `更新 ${saved.regionName} ${saved.year} 年计发基数为 ${saved.wageBase} 元/月`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { region: saved },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/admin/pension-bases/import-text', async (req, reply) => {
    const access = await guard(req, reply);
    if (!access) return;
    const parsed = z
      .object({
        regionCode: z.string().trim().min(2).max(16),
        year: z.number().int().min(2000).max(2100),
        text: z.string().min(6, '请粘贴公告正文'),
        sourceUrl: z.string().trim().url().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '导入参数无效',
          requestId: req.id,
        },
      });
    }
    const existing = await db.getPensionBase(parsed.data.regionCode);
    if (!existing) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '未找到对应省/市', requestId: req.id },
      });
    }
    const extracted = extractWageBaseFromText(parsed.data.text);
    if (extracted === null) {
      return reply.status(400).send({
        error: {
          code: 'PARSE_FAILED',
          message: '未能从原文中识别出计发基数金额（例：12049元/月），请手动填入',
          requestId: req.id,
        },
      });
    }
    const saved = await db.upsertPensionBase({
      regionCode: existing.regionCode,
      regionName: existing.regionName,
      year: parsed.data.year,
      wageBase: extracted,
      transitionCoeff: existing.transitionCoeff,
      source: 'official',
      sourceUrl: parsed.data.sourceUrl ?? existing.sourceUrl,
      note: existing.note,
    });
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'pension_base.import_text',
      targetType: 'pension_base',
      targetId: saved.regionCode,
      detail: `从公告原文解析 ${saved.regionName} ${saved.year} 年计发基数：${saved.wageBase} 元/月`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { region: saved, extracted },
      meta: { source: 'official' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get(
    '/api/v1/admin/leads',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      if (!(await guard(req, reply))) return;

      const query = req.query as { limit?: string };
      const limitRaw = Number(query.limit ?? '100');
      const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 500) : 100;

      const leads = await db.listLeads(limit);
      reply.header('Cache-Control', 'private, no-store');
      return {
        data: { count: leads.length, leads },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  app.get(
    '/api/v1/admin/holiday-status',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req, reply) => {
      if (!(await guard(req, reply))) return;

      const years = (await db.getYearSummaries()).map((s) => ({
        year: s.year,
        days: s.days,
        source: s.officialDays > 0 ? ('official' as const) : ('computed' as const),
        officialDays: s.officialDays,
        legalDays: s.legalDays,
        observedOffDays: s.observedOffDays,
        makeupWorkdays: s.makeupWorkdays,
        sourceUrl: s.sourceUrl,
      }));

      reply.header('Cache-Control', 'private, no-store');
      return {
        data: { years },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  app.post(
    '/api/v1/admin/holiday-refresh',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const access = await guard(req, reply);
      if (!access) return;

      const parsed = z
        .object({ year: z.number().int().min(2000).max(2100) })
        .safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: '需要 year 参数（2000–2100）',
            requestId: req.id,
          },
        });
      }
      const year = parsed.data.year;
      const settings = await db.getSystemSettings();
      if (!settings.govCnEnabled) {
        return reply.status(403).send({
          error: {
            code: 'GOV_CN_DISABLED',
            message: '后台已关闭 gov.cn 自动抓取，请使用手工灌入公告原文',
            requestId: req.id,
          },
        });
      }

      const discovered = await discoverNotice(year);
      if (!discovered) {
        return reply.status(404).send({
          error: {
            code: 'NOTICE_NOT_FOUND',
            message: `未检索到 ${year} 年的节假日安排公告（可能尚未发布）`,
            requestId: req.id,
          },
        });
      }

      const result = await fetchAndParseYear(year);
      if (!result) {
        return reply.status(502).send({
          error: {
            code: 'NOTICE_INVALID',
            message: '公告抓取或解析失败，未做任何改动',
            requestId: req.id,
          },
        });
      }

      const days = applyOfficialOverrides(generateDaysForYear(year), result.notice, result.sourceUrl);
      await db.transaction(async () => {
        for (const day of days) await db.upsertDay(day);
      });
      invalidateScope(scope);

      await db.insertAuditLog({
        id: randomUUID(),
        actorId: access.actor?.id ?? null,
        actorName: access.actor?.username ?? 'api-key',
        action: 'holiday.refresh',
        targetType: 'year',
        targetId: String(year),
        detail: `从 gov.cn 刷新 ${year} 年假日数据（写入 ${days.length} 天）`,
      });

      reply.header('Cache-Control', 'no-store');
      return {
        data: {
          year,
          sourceUrl: result.sourceUrl,
          title: result.title,
          holidays: result.notice.holidays,
          makeupWork: result.notice.makeupWork,
          daysWritten: days.length,
        },
        meta: { source: 'official' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  app.post(
    '/api/v1/admin/holiday-import',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const access = await guard(req, reply);
      if (!access) return;

      const parsed = z
        .object({
          year: z.number().int().min(2000).max(2100),
          text: z.string().min(20, '公告原文太短'),
          sourceUrl: z.string().url().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }
      const { year, text: noticeText, sourceUrl } = parsed.data;

      const notice = parseNoticeText(noticeText, year);
      if (notice.holidays.length < 3) {
        return reply.status(400).send({
          error: {
            code: 'NOTICE_INVALID',
            message:
              '从这段原文里只解析出 ' +
              `${notice.holidays.length} 段假期（少于 3 段），` +
              '请检查是否粘贴了完整正文',
            requestId: req.id,
          },
        });
      }

      const days = applyOfficialOverrides(generateDaysForYear(year), notice, sourceUrl ?? null);
      await db.transaction(async () => {
        for (const day of days) await db.upsertDay(day);
      });
      invalidateScope(scope);

      await db.insertAuditLog({
        id: randomUUID(),
        actorId: access.actor?.id ?? null,
        actorName: access.actor?.username ?? 'api-key',
        action: 'holiday.import',
        targetType: 'year',
        targetId: String(year),
        detail: `手工灌入 ${year} 年公告原文（解析 ${notice.holidays.length} 段假期）`,
      });

      reply.header('Cache-Control', 'no-store');
      return {
        data: {
          year,
          sourceUrl: sourceUrl ?? null,
          holidays: notice.holidays,
          makeupWork: notice.makeupWork,
          daysWritten: days.length,
        },
        meta: { source: 'official' as const, generatedAt: new Date().toISOString() },
      };
    },
  );
}
