import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { checkAdminAccess, type ApiKeyRecord } from '../lib/auth.js';
import { generateTokenSecret } from '../lib/security.js';
import { invalidateScope } from '../lib/cache.js';
import { generateDaysForYear, applyOfficialOverrides } from '@holiday/shared/holiday-rules';
import { fetchAndParseYear, discoverNotice } from '@holiday/shared/govCn';
import { parseNoticeText } from '@holiday/shared/notice';
import { extractWageBaseFromText } from '@holiday/shared';
import type { ApplicationStatus } from '@holiday/shared';

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
  rateLimit: z.number().int().min(60).max(10000).optional(),
});

const settingsPatchSchema = z.object({
  siteName: z.string().trim().min(1).max(60).optional(),
  siteDescription: z.string().trim().max(240).optional(),
  allowRegistration: z.boolean().optional(),
  requireTokenForMcp: z.boolean().optional(),
  anonymousRateLimit: z.number().int().min(10).max(10000).optional(),
  keyedRateLimit: z.number().int().min(10).max(100000).optional(),
  proxyAllowHosts: z.array(z.string().trim().min(1)).optional(),
  govCnEnabled: z.boolean().optional(),
  defaultYears: z.array(z.number().int().min(2000).max(2100)).optional(),
});

export default async function adminRoutes(
  app: FastifyInstance,
  opts: { db: DataStore; apiKeys: ApiKeyRecord[]; scope: string },
): Promise<void> {
  const { db, scope } = opts;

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

  app.get('/api/v1/admin/users', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const users = await db.listUsers(200);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: users.length, users },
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
    const updated = await db.saveSystemSettings(parsed.data, access.actor?.id ?? 'api-key');
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: access.actor?.id ?? null,
      actorName: access.actor?.username ?? 'api-key',
      action: 'settings.update',
      targetType: 'system',
      targetId: 'settings',
      detail: `更新系统设置字段：${Object.keys(parsed.data).join(', ')}`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { settings: updated },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/admin/audit-logs', async (req, reply) => {
    if (!(await guard(req, reply))) return;
    const logs = await db.listAuditLogs(100);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: logs.length, logs },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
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
