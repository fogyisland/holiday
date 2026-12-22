import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { getSessionUser } from '../lib/auth.js';

const createAppSchema = z.object({
  kind: z.enum(['api', 'mcp', 'both']),
  name: z.string().trim().min(2, '请填写应用/用途名称（至少 2 字）').max(80),
  purpose: z.string().trim().min(5, '请简要说明使用场景（至少 5 字）').max(500),
  requestedRateLimit: z.number().int().min(60).max(6000).optional(),
});

/**
 * 保存记录的硬上限。
 *
 * `input` / `result` 是任意 JSON（`z.unknown()`），过去**没有任何上限**：
 * 一次请求就能往库里塞接近 1MB（Fastify 默认 bodyLimit）的数据，
 * 每用户条数也不限——登录用户可以把数据库写爆。
 */
const MAX_RECORD_JSON_BYTES = 32 * 1024;
const MAX_RECORDS_PER_USER = 200;

/** 序列化后的字节数；不可序列化（循环引用等）按超限处理。 */
function jsonBytes(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value ?? {}), 'utf8');
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

const createRecordSchema = z
  .object({
    kind: z.enum(['pay', 'pension', 'schedule', 'timetable', 'subjects']),
    title: z.string().trim().min(1, '请填写记录标题').max(120),
    input: z.unknown(),
    result: z.unknown(),
  })
  .superRefine((data, ctx) => {
    if (jsonBytes(data.input) > MAX_RECORD_JSON_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['input'],
        message: `记录输入过大（上限 ${MAX_RECORD_JSON_BYTES / 1024}KB）`,
      });
    }
    if (jsonBytes(data.result) > MAX_RECORD_JSON_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['result'],
        message: `记录结果过大（上限 ${MAX_RECORD_JSON_BYTES / 1024}KB）`,
      });
    }
  });

export default async function tokenRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  app.get('/api/v1/me/applications', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录后再查看申请记录', requestId: req.id },
      });
    }
    const applications = await db.listUserApplications(user.id);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { applications },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/me/applications', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录后再提交申请', requestId: req.id },
      });
    }
    const parsed = createAppSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const application = await db.createTokenApplication({
      id: randomUUID(),
      userId: user.id,
      kind: parsed.data.kind,
      name: parsed.data.name,
      purpose: parsed.data.purpose,
      requestedRateLimit: parsed.data.requestedRateLimit ?? 600,
    });
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: user.id,
      actorName: user.username,
      action: 'application.create',
      targetType: 'token_application',
      targetId: application.id,
      detail: `申请 ${application.kind.toUpperCase()} Token：${application.name}`,
    });
    reply.header('Cache-Control', 'no-store');
    return reply.status(201).send({
      data: { application },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    });
  });

  app.get('/api/v1/me/tokens', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录', requestId: req.id },
      });
    }
    const tokens = await db.listUserTokens(user.id);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { tokens },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/me/tokens/:id/revoke', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录', requestId: req.id },
      });
    }
    const { id } = req.params as { id: string };
    const token = await db.getApiTokenById(id);
    if (!token || token.userId !== user.id) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '未找到该 Token', requestId: req.id },
      });
    }
    await db.revokeApiToken(id);
    await db.insertAuditLog({
      id: randomUUID(),
      actorId: user.id,
      actorName: user.username,
      action: 'token.revoke_self',
      targetType: 'api_token',
      targetId: id,
      detail: `用户吊销自己的 Token：${token.name}`,
    });
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true, id },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/me/records', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录', requestId: req.id },
      });
    }
    const records = await db.listUserRecords(user.id, 100);
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { count: records.length, records },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.post('/api/v1/me/records', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录后再保存记录', requestId: req.id },
      });
    }
    const parsed = createRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '记录参数无效',
          requestId: req.id,
        },
      });
    }
    // 每用户条数配额：没有它的话，登录用户可以把数据库无限写大。
    if ((await db.countUserRecords(user.id)) >= MAX_RECORDS_PER_USER) {
      return reply.status(409).send({
        error: {
          code: 'RECORD_LIMIT_REACHED',
          message: `已保存的记录达到上限（${MAX_RECORDS_PER_USER} 条），请先删除旧记录`,
          requestId: req.id,
        },
      });
    }
    const record = await db.createUserRecord({
      id: randomUUID(),
      userId: user.id,
      kind: parsed.data.kind,
      title: parsed.data.title,
      inputJson: JSON.stringify(parsed.data.input ?? {}),
      resultJson: JSON.stringify(parsed.data.result ?? {}),
    });
    reply.header('Cache-Control', 'no-store');
    return reply.status(201).send({
      data: { record },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    });
  });

  app.delete('/api/v1/me/records/:id', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: '请先登录', requestId: req.id },
      });
    }
    const { id } = req.params as { id: string };
    const deleted = await db.deleteUserRecord(id, user.id);
    if (!deleted) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '未找到该记录', requestId: req.id },
      });
    }
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true, id },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });
}
