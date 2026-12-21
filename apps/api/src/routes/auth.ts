import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { testMysqlConnection } from '@holiday/db';
import {
  clearSessionCookie,
  generateSessionToken,
  hashPassword,
  readSessionCookie,
  SESSION_TTL_MS,
  setSessionCookie,
  verifyPassword,
} from '../lib/security.js';
import { getSessionUser } from '../lib/auth.js';
import { isMysqlBackendActive } from '../lib/db.js';

const initSchema = z.object({
  username: z.string().trim().min(2, '管理员用户名至少 2 个字符').max(40),
  email: z.string().trim().email('请输入有效邮箱').max(120),
  password: z.string().min(6, '密码至少 6 位').max(128),
  siteName: z.string().trim().min(1).max(60).optional(),
  siteDescription: z.string().trim().max(240).optional(),
  allowRegistration: z.boolean().optional(),
  requireTokenForMcp: z.boolean().optional(),
  anonymousRateLimit: z.number().int().min(10).max(10000).optional(),
  keyedRateLimit: z.number().int().min(10).max(100000).optional(),
  proxyAllowHosts: z.array(z.string().trim().min(1)).optional(),
  govCnEnabled: z.boolean().optional(),
});

const registerSchema = z.object({
  username: z.string().trim().min(2, '用户名至少 2 个字符').max(40),
  email: z.string().trim().email('请输入有效邮箱').max(120),
  password: z.string().min(6, '密码至少 6 位').max(128),
});

const loginSchema = z.object({
  login: z.string().trim().min(1, '请输入用户名或邮箱'),
  password: z.string().min(1, '请输入密码'),
});

export default async function authRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  /** 公开系统状态（不含敏感配置）。 */
  app.get('/api/v1/system/status', async (_req, reply) => {
    const settings = await db.getSystemSettings();
    const userCount = await db.countUsers();
    const initialized = settings.initialized || userCount > 0;
    reply.header('Cache-Control', 'no-store');
    return {
      data: {
        initialized,
        siteName: settings.siteName,
        siteDescription: settings.siteDescription,
        allowRegistration: settings.allowRegistration,
        requireTokenForMcp: settings.requireTokenForMcp,
        anonymousRateLimit: settings.anonymousRateLimit,
        keyedRateLimit: settings.keyedRateLimit,
        dbBackend: isMysqlBackendActive() ? 'mysql' : 'sqlite',
      },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  const testDbSchema = z.object({
    url: z.string().trim().optional(),
    host: z.string().trim().min(1).default('127.0.0.1'),
    port: z.number().int().min(1).max(65535).default(3306),
    user: z.string().trim().min(1).default('root'),
    password: z.string().default(''),
    database: z.string().trim().min(1).default('holiday'),
    initSchema: z.boolean().optional(),
  });

  /** 测试 MySQL 数据库连通性（并可选执行 schema.mysql.sql 建表）。 */
  app.post(
    '/api/v1/system/test-db',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const settings = await db.getSystemSettings();
      if (settings.initialized || (await db.countUsers()) > 0) {
        return reply.status(409).send({
          error: {
            code: 'ALREADY_INITIALIZED',
            message: '系统已完成初始化，如需变更数据库请修改环境变量 MYSQL_URL 并重启服务',
            requestId: req.id,
          },
        });
      }

      const parsed = testDbSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '数据库连接参数无效',
            requestId: req.id,
          },
        });
      }

      try {
        const result = await testMysqlConnection(
          parsed.data.url
            ? { url: parsed.data.url }
            : {
                host: parsed.data.host,
                port: parsed.data.port,
                user: parsed.data.user,
                password: parsed.data.password,
                database: parsed.data.database,
              },
          { initSchema: parsed.data.initSchema },
        );
        reply.header('Cache-Control', 'no-store');
        return {
          data: result,
          meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
        };
      } catch (err) {
        return reply.status(502).send({
          error: {
            code: 'MYSQL_CONNECT_FAILED',
            message: err instanceof Error ? err.message : 'MySQL 连接失败',
            requestId: req.id,
          },
        });
      }
    },
  );

  /** 系统初始化：仅在尚无用户且未初始化时可用。 */
  app.post(
    '/api/v1/system/init',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const settings = await db.getSystemSettings();
      if (settings.initialized || (await db.countUsers()) > 0) {
        return reply.status(409).send({
          error: {
            code: 'ALREADY_INITIALIZED',
            message: '系统已完成初始化，如需修改请使用管理员账号登录后台',
            requestId: req.id,
          },
        });
      }

      const parsed = initSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }
      const input = parsed.data;
      const userId = randomUUID();
      const user = await db.createUser({
        id: userId,
        username: input.username,
        email: input.email.toLowerCase(),
        passwordHash: hashPassword(input.password),
        role: 'admin',
        status: 'active',
      });

      const nextSettings = await db.saveSystemSettings(
        {
          initialized: true,
          siteName: input.siteName ?? settings.siteName,
          siteDescription: input.siteDescription ?? settings.siteDescription,
          allowRegistration: input.allowRegistration ?? settings.allowRegistration,
          requireTokenForMcp: input.requireTokenForMcp ?? settings.requireTokenForMcp,
          anonymousRateLimit: input.anonymousRateLimit ?? settings.anonymousRateLimit,
          keyedRateLimit: input.keyedRateLimit ?? settings.keyedRateLimit,
          proxyAllowHosts: input.proxyAllowHosts ?? settings.proxyAllowHosts,
          govCnEnabled: input.govCnEnabled ?? settings.govCnEnabled,
        },
        user.id,
      );

      await db.insertAuditLog({
        id: randomUUID(),
        actorId: user.id,
        actorName: user.username,
        action: 'system.init',
        targetType: 'system',
        targetId: 'settings',
        detail: `完成系统初始化并创建管理员 ${user.username}`,
      });

      const token = generateSessionToken();
      await db.createSession(token, user.id, new Date(Date.now() + SESSION_TTL_MS).toISOString());
      setSessionCookie(reply, token);
      reply.header('Cache-Control', 'no-store');
      return reply.status(201).send({
        data: { user, settings: nextSettings },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      });
    },
  );

  /** 普通用户注册。 */
  app.post(
    '/api/v1/auth/register',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const settings = await db.getSystemSettings();
      // 系统尚未初始化时不允许走公开注册：否则第一个注册者会绕过 /init 向导
      // 直接拿到管理员角色，跳过初始化参数配置。
      if (!settings.initialized && (await db.countUsers()) === 0) {
        return reply.status(403).send({
          error: {
            code: 'SYSTEM_NOT_INITIALIZED',
            message: '系统尚未初始化，请先访问 /init 创建管理员账号',
            requestId: req.id,
          },
        });
      }
      if (!settings.allowRegistration) {
        return reply.status(403).send({
          error: {
            code: 'REGISTRATION_DISABLED',
            message: '当前系统已关闭公开注册，请联系管理员',
            requestId: req.id,
          },
        });
      }

      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }
      const { username, email, password } = parsed.data;
      const normalizedEmail = email.toLowerCase();

      if ((await db.getUserByLogin(username)) || (await db.getUserByLogin(normalizedEmail))) {
        return reply.status(409).send({
          error: {
            code: 'USER_EXISTS',
            message: '用户名或邮箱已被注册',
            requestId: req.id,
          },
        });
      }

      const user = await db.createUser({
        id: randomUUID(),
        username,
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role: 'user',
        status: 'active',
      });

      await db.insertAuditLog({
        id: randomUUID(),
        actorId: user.id,
        actorName: user.username,
        action: 'auth.register',
        targetType: 'user',
        targetId: user.id,
        detail: `用户注册（角色：${user.role}）`,
      });

      const token = generateSessionToken();
      await db.createSession(token, user.id, new Date(Date.now() + SESSION_TTL_MS).toISOString());
      setSessionCookie(reply, token);
      reply.header('Cache-Control', 'no-store');
      return reply.status(201).send({
        data: { user },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      });
    },
  );

  /** 登录。 */
  app.post(
    '/api/v1/auth/login',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }
      const { login, password } = parsed.data;
      const user =
        (await db.getUserByLogin(login)) ?? (await db.getUserByLogin(login.toLowerCase()));
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return reply.status(401).send({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: '用户名/邮箱或密码错误',
            requestId: req.id,
          },
        });
      }
      if (user.status !== 'active') {
        return reply.status(403).send({
          error: {
            code: 'USER_DISABLED',
            message: '该账号已被禁用，请联系管理员',
            requestId: req.id,
          },
        });
      }

      await db.touchUserLogin(user.id);
      const token = generateSessionToken();
      await db.createSession(token, user.id, new Date(Date.now() + SESSION_TTL_MS).toISOString());
      setSessionCookie(reply, token);
      reply.header('Cache-Control', 'no-store');
      const { passwordHash: _ignored, ...publicUser } = user;
      void _ignored;
      return {
        data: { user: publicUser },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  /** 登出。 */
  app.post('/api/v1/auth/logout', async (req, reply) => {
    const token = readSessionCookie(req);
    if (token) await db.deleteSession(token);
    clearSessionCookie(reply);
    reply.header('Cache-Control', 'no-store');
    return {
      data: { ok: true },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /** 当前登录用户。 */
  app.get('/api/v1/auth/me', async (req, reply) => {
    const user = await getSessionUser(req, db);
    if (!user) {
      return reply.status(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: '请先登录',
          requestId: req.id,
        },
      });
    }
    reply.header('Cache-Control', 'private, no-store');
    return {
      data: { user },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });
}
