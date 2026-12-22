import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { basename } from 'node:path';
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { mysqlConfigFromEnv, testMysqlConnection } from '@holiday/db';
import type { PublicUser, SystemSettings } from '@holiday/shared';
import {
  clearSessionCookie,
  dummyVerify,
  generateSessionToken,
  hashPassword,
  readSessionCookie,
  ScryptOverloadError,
  SESSION_TTL_MS,
  setSessionCookie,
  verifyPassword,
} from '../lib/security.js';
import { getSessionUser } from '../lib/auth.js';
import { isMysqlBackendActive, shouldUseMysql } from '../lib/db.js';
import { createInitState, type InitState } from '../lib/initState.js';
import {
  applyPreparedEnvToProcess,
  DB_ENV_KEYS,
  ENV_FIELDS,
  EnvConfigValidationError,
  envExampleFileFor,
  prepareEnvConfigUpdate,
  writePreparedEnvConfig,
} from '../lib/envConfig.js';
import { readEnvFileValues, writeEnvFileContent } from '../lib/envFile.js';
import { seedInitialData, type SeedInitReport } from '../lib/seedInit.js';

const initSchema = z.object({
  username: z.string().trim().min(2, '管理员用户名至少 2 个字符').max(40),
  email: z.string().trim().email('请输入有效邮箱').max(120),
  password: z.string().min(8, '密码至少 8 位').max(128),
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
  password: z.string().min(8, '密码至少 8 位').max(128),
});

const loginSchema = z.object({
  login: z.string().trim().min(1, '请输入用户名或邮箱'),
  password: z.string().min(1, '请输入密码'),
});

/**
 * 数据库连通性测试的请求体。
 *
 * **只**接受 `initSchema`。主机、端口、账号、密码、库名一律不接受 ——
 * 目标由服务端的 `MYSQL_URL` / `MYSQL_HOST` 决定（理由见路由里的注释）。
 */
const testDbSchema = z.object({
  initSchema: z.boolean().optional(),
});

/** 初始化向导第一页：连接数据库并写入 .env 的请求体。 */
const initEnvSchema = z
  .object({
    backend: z.enum(['mysql', 'sqlite']),
    mysql: z
      .object({
        host: z.string().trim().min(1, '请填写数据库主机').max(255),
        port: z.coerce.number().int().min(1, '端口范围 1-65535').max(65535, '端口范围 1-65535'),
        database: z.string().trim().min(1, '请填写数据库名').max(100),
        user: z.string().trim().min(1, '请填写数据库用户名').max(100),
        password: z.string().max(500).optional(),
        poolLimit: z.coerce.number().int().min(1).max(1000).optional(),
      })
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.backend === 'mysql' && !value.mysql) {
      ctx.addIssue({ code: 'custom', message: '请填写 MySQL 连接信息', path: ['mysql'] });
    }
  });

interface ResolvedMysqlConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  poolLimit: number;
  configured: boolean;
}

/** 解析当前生效的 MySQL 配置（支持 MYSQL_URL 或独立 MYSQL_* 字段）。 */
function resolveMysqlConfig(env: NodeJS.ProcessEnv): ResolvedMysqlConfig {
  const url = env.MYSQL_URL?.trim();
  const poolLimit =
    Number(env.MYSQL_POOL_LIMIT ?? 10) > 0 ? Number(env.MYSQL_POOL_LIMIT ?? 10) : 10;
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'mysql:') {
        return {
          host: parsed.hostname || '127.0.0.1',
          port: parsed.port ? Number(parsed.port) : 3306,
          user: decodeURIComponent(parsed.username) || 'root',
          password: decodeURIComponent(parsed.password),
          database: decodeURIComponent(parsed.pathname.replace(/^\//, '')) || 'holiday',
          poolLimit,
          configured: true,
        };
      }
    } catch {
      // URL 格式异常时回退到独立字段
    }
  }
  return {
    host: env.MYSQL_HOST?.trim() || '127.0.0.1',
    port: Number(env.MYSQL_PORT ?? 3306) > 0 ? Number(env.MYSQL_PORT ?? 3306) : 3306,
    user: env.MYSQL_USER?.trim() || 'root',
    password: env.MYSQL_PASSWORD ?? '',
    database: env.MYSQL_DATABASE?.trim() || 'holiday',
    poolLimit,
    configured: Boolean(env.MYSQL_HOST || env.MYSQL_USER || env.MYSQL_PASSWORD || env.MYSQL_DATABASE),
  };
}

/** 返回给初始化页面的 MySQL 配置视图（不回显密码）。 */
function publicMysqlView(env: NodeJS.ProcessEnv): {
  host: string;
  port: number;
  database: string;
  user: string;
  poolLimit: number;
  hasPassword: boolean;
  configured: boolean;
} {
  const config = resolveMysqlConfig(env);
  return {
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    poolLimit: config.poolLimit,
    hasPassword: config.password !== '',
    configured: config.configured,
  };
}

/**
 * 修改密码的请求体。
 *
 * 新密码与初始化 / 注册保持同一套策略：至少 8 位。
 * 过去初始化与注册只要求 6 位、改密码却要 8 位——新账号反而更弱。
 */
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(8, '新密码至少 8 位').max(128),
});

export default async function authRoutes(
  app: FastifyInstance,
  opts: {
    db: DataStore;
    initState?: InitState;
    envFile?: string | null;
    envExampleFile?: string | null;
    reconnectStore?: (nextEnv: NodeJS.ProcessEnv) => Promise<void>;
  },
): Promise<void> {
  const { db } = opts;
  const envFile = opts.envFile ?? null;
  const envExampleFile = opts.envExampleFile ?? null;
  const reconnectStore = opts.reconnectStore;
  const initState =
    opts.initState ??
    createInitState({
      envFile: null,
      isDatabaseInitialized: async () => {
        const settings = await db.getSystemSettings();
        return settings.initialized || (await db.countUsers()) > 0;
      },
    });

  /**
   * 登录失败退避（**账号级**）。
   *
   * IP 级限流（30 次/分钟）挡不住分布式撞库：N 个 IP 每个试几次就够了。
   * 这里再按「登录名」加一层：连续失败 5 次开始退避，之后每次失败退避翻倍，
   * 最长 15 分钟；登录成功即清零。
   *
   * 只存在内存里（单进程部署够用）；重启即清零，不影响安全性。
   */
  const LOGIN_WINDOW_MS = 15 * 60 * 1000;
  const MAX_LOGIN_FAILURES = 5;
  const BASE_LOCKOUT_MS = 60 * 1000;
  const MAX_LOCKOUT_MS = 15 * 60 * 1000;
  const MAX_TRACKED_LOGINS = 5000;
  const loginFailures = new Map<
    string,
    { count: number; firstFailureAt: number; blockedUntil: number }
  >();

  const pruneLoginFailures = (now: number): void => {
    for (const [key, state] of loginFailures) {
      if (now - state.firstFailureAt > LOGIN_WINDOW_MS && state.blockedUntil <= now) {
        loginFailures.delete(key);
      }
    }
    // 随机用户名可能把 Map 撑爆：超过上限时删掉最旧的条目。
    while (loginFailures.size > MAX_TRACKED_LOGINS) {
      const oldest = loginFailures.keys().next().value;
      if (oldest === undefined) break;
      loginFailures.delete(oldest);
    }
  };

  const getLoginFailure = (
    key: string,
    now: number,
  ): { count: number; firstFailureAt: number; blockedUntil: number } | undefined => {
    const state = loginFailures.get(key);
    if (!state) return undefined;
    if (state.blockedUntil <= now && now - state.firstFailureAt > LOGIN_WINDOW_MS) {
      loginFailures.delete(key);
      return undefined;
    }
    return state;
  };

  const recordLoginFailure = (key: string, now: number): void => {
    pruneLoginFailures(now);
    const existing = getLoginFailure(key, now);
    const state = existing
      ? { ...existing, count: existing.count + 1 }
      : { count: 1, firstFailureAt: now, blockedUntil: 0 };
    if (state.count >= MAX_LOGIN_FAILURES) {
      const over = state.count - MAX_LOGIN_FAILURES;
      state.blockedUntil = now + Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * 2 ** over);
    }
    loginFailures.set(key, state);
  };

  const clearLoginFailures = (key: string): void => {
    loginFailures.delete(key);
  };

  /** 公开系统状态（不含敏感配置）。 */
  app.get('/api/v1/system/status', async (_req, reply) => {
    const settings = await db.getSystemSettings();
    const userCount = await db.countUsers();
    // `.env` 的 is_initialized=true 同样视为已初始化（/init 锁定）。
    const initialized = (await initState.isInitialized()) || settings.initialized || userCount > 0;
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

  /**
   * 测试数据库连通性（并可选执行 schema.mysql.sql 建表）。
   *
   * ## 只能连「本服务已配置」的那个库
   *
   * 过去这个接口接受请求里的 host / port / user / password / database，
   * 于是在**全新部署**（尚无用户、`system.initialized` 未设）时它完全公开：
   *
   * ```
   * POST /api/v1/system/test-db {"host":"192.168.1.1","port":3306,...}
   * → 502 {"error":{"message":"connect ECONNREFUSED 192.168.1.1:3306"}}
   * ```
   *
   * 这等于把服务变成了内网端口扫描器 + MySQL 凭据爆破器，
   * 而且错误原文把内网地址与数据库账号信息一并回显。
   *
   * 现在**目标完全由服务端环境变量决定**，请求里带什么主机参数都会被忽略：
   * - 换库 → 改 `.env` 的 `MYSQL_URL` 后重启，再来点测试；
   * - 密码也不接受覆盖 —— 否则就成了针对已知主机的在线爆破口。
   */
  app.post(
    '/api/v1/system/test-db',
    { config: { rateLimit: { max: 3, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const settings = await db.getSystemSettings();
      if ((await initState.isInitialized()) || settings.initialized || (await db.countUsers()) > 0) {
        return reply.status(409).send({
          error: {
            code: 'ALREADY_INITIALIZED',
            message: '系统已完成初始化，如需变更数据库请修改环境变量 MYSQL_URL 并重启服务',
            requestId: req.id,
          },
        });
      }

      // zod 会剥掉未声明的键 —— host / port / user / password / database
      // 传了也没用，目标只认服务端配置。
      const parsed = testDbSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }

      const config = mysqlConfigFromEnv();
      if (!shouldUseMysql()) {
        return reply.status(400).send({
          error: {
            code: 'MYSQL_NOT_CONFIGURED',
            message:
              '本服务尚未配置 MySQL（请在 .env 中设置 MYSQL_URL 或 MYSQL_HOST 后重启服务）；' +
              '出于安全考虑，连接测试只针对已配置的数据库，不接受请求指定的目标。',
            requestId: req.id,
          },
        });
      }

      try {
        const result = await testMysqlConnection(config, { initSchema: parsed.data.initSchema });
        reply.header('Cache-Control', 'no-store');
        return {
          data: result,
          meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
        };
      } catch (err) {
        // 错误原文（ECONNREFUSED 192.168.x.x:3306 / Access denied for user 'root'@...）
        // 会泄露内网地址与数据库账号信息 —— 只进日志，不回给客户端。
        req.log.error({ err }, 'MySQL 连接测试失败');
        return reply.status(502).send({
          error: {
            code: 'MYSQL_CONNECT_FAILED',
            message:
              'MySQL 连接失败，请检查 .env 中的 MYSQL_URL 配置（主机、端口、账号、密码与库名）。' +
              '详细原因见服务端日志。',
            requestId: req.id,
          },
        });
      }
    },
  );

  /** 初始化向导第一页：读取当前数据库配置（密码不回显，只返回是否已配置）。 */
  app.get('/api/v1/system/init-env', async (req, reply) => {
    const settings = await db.getSystemSettings();
    if ((await initState.isInitialized()) || settings.initialized || (await db.countUsers()) > 0) {
      return reply.status(409).send({
        error: { code: 'ALREADY_INITIALIZED', message: '系统已完成初始化', requestId: req.id },
      });
    }
    if (!envFile) {
      return reply.status(503).send({
        error: {
          code: 'ENV_FILE_DISABLED',
          message: '当前运行模式未启用 .env 文件管理',
          requestId: req.id,
        },
      });
    }
    const existingValues = readEnvFileValues(envFile);
    const effectiveEnv = { ...process.env, ...existingValues };
    reply.header('Cache-Control', 'no-store');
    return {
      data: {
        backend: shouldUseMysql(effectiveEnv) ? 'mysql' : 'sqlite',
        mysql: publicMysqlView(effectiveEnv),
        envFileName: basename(envFile),
        envExists: existsSync(envFile),
        exampleExists: existsSync(envExampleFile ?? envExampleFileFor(envFile)),
      },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  /**
   * 初始化向导第一页：连接数据库并验证，验证通过后按 .env.example 写入 .env 并切换到该数据库。
   * - MySQL：先测试连接并执行 schema.mysql.sql 建表，失败不写 .env；
   * - SQLite：写入 DB_BACKEND=sqlite 并打开/校验本地库文件；
   * - 写入后立即切换当前进程数据库连接，供后续步骤继续。
   */
  app.put(
    '/api/v1/system/init-env',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const settings = await db.getSystemSettings();
      if ((await initState.isInitialized()) || settings.initialized || (await db.countUsers()) > 0) {
        return reply.status(409).send({
          error: {
            code: 'ALREADY_INITIALIZED',
            message: '系统已完成初始化，如需修改环境配置请登录后台使用「环境配置」',
            requestId: req.id,
          },
        });
      }
      if (!envFile) {
        return reply.status(503).send({
          error: {
            code: 'ENV_FILE_DISABLED',
            message: '当前运行模式未启用 .env 文件管理',
            requestId: req.id,
          },
        });
      }
      const parsed = initEnvSchema.safeParse(req.body ?? {});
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
      const existingValues = readEnvFileValues(envFile);
      const effectiveEnv = { ...process.env, ...existingValues };
      const currentMysql = resolveMysqlConfig(effectiveEnv);
      const envValues: Record<string, string> = {};
      if (input.backend === 'mysql') {
        const mysql = input.mysql!;
        const password =
          mysql.password && mysql.password !== '' ? mysql.password : currentMysql.password;
        const hostPart = mysql.host.includes(':') ? `[${mysql.host}]` : mysql.host;
        const url =
          `mysql://${encodeURIComponent(mysql.user)}:${encodeURIComponent(password)}@` +
          `${hostPart}:${mysql.port}/${encodeURIComponent(mysql.database)}`;
        envValues.DB_BACKEND = 'mysql';
        envValues.MYSQL_URL = url;
        envValues.MYSQL_HOST = '';
        envValues.MYSQL_PORT = '';
        envValues.MYSQL_USER = '';
        envValues.MYSQL_PASSWORD = '';
        envValues.MYSQL_DATABASE = '';
        envValues.MYSQL_POOL_LIMIT = String(mysql.poolLimit ?? 10);
      } else {
        envValues.DB_BACKEND = 'sqlite';
        envValues.MYSQL_URL = '';
        envValues.MYSQL_HOST = '';
        envValues.MYSQL_PORT = '';
        envValues.MYSQL_USER = '';
        envValues.MYSQL_PASSWORD = '';
        envValues.MYSQL_DATABASE = '';
        envValues.MYSQL_POOL_LIMIT = '';
      }

      let prepared;
      try {
        prepared = prepareEnvConfigUpdate(envFile, envExampleFile, envValues, {
          clearSecrets: true,
        });
      } catch (err) {
        if (err instanceof EnvConfigValidationError) {
          return reply.status(400).send({
            error: { code: 'INVALID_BODY', message: err.message, requestId: req.id },
          });
        }
        throw err;
      }

      if (input.backend === 'mysql') {
        const config = mysqlConfigFromEnv(prepared.nextEnv);
        try {
          // 全新部署首次初始化：测试连接并按 schema.mysql.sql 建表；失败不写入 .env。
          await testMysqlConnection(config, { initSchema: true });
        } catch (err) {
          req.log.error({ err }, '初始化向导：MySQL 连接/建表失败');
          return reply.status(502).send({
            error: {
              code: 'MYSQL_CONNECT_FAILED',
              message:
                'MySQL 连接失败，请检查数据库配置（主机、端口、账号、密码、库名）。详细原因见服务端日志。',
              requestId: req.id,
            },
          });
        }
      }

      const previousContent = existsSync(envFile) ? readFileSync(envFile, 'utf8') : null;
      const managedKeys = new Set<string>([
        ...ENV_FIELDS.map((field) => field.key),
        ...DB_ENV_KEYS,
        ...Object.keys(prepared.overrides),
      ]);
      const previousProcessEnv = new Map<string, string | undefined>();
      for (const key of managedKeys) previousProcessEnv.set(key, process.env[key]);

      try {
        writePreparedEnvConfig(envFile, envExampleFile, prepared);
        applyPreparedEnvToProcess(prepared);
        if (reconnectStore) await reconnectStore(process.env);
      } catch (err) {
        req.log.error({ err }, '初始化向导：写入 .env / 切换数据库失败');
        for (const [key, value] of previousProcessEnv) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
        try {
          if (previousContent === null) rmSync(envFile, { force: true });
          else writeEnvFileContent(envFile, previousContent, { backup: false });
        } catch (rollbackErr) {
          req.log.error({ err: rollbackErr }, '回滚 .env 失败');
        }
        return reply.status(502).send({
          error: {
            code: 'INIT_ENV_APPLY_FAILED',
            message: '应用数据库配置失败，已尝试恢复原 .env 配置，请查看服务端日志后重试',
            requestId: req.id,
          },
        });
      }

      reply.header('Cache-Control', 'no-store');
      return {
        data: {
          backend: input.backend,
          mysql: publicMysqlView({ ...process.env, ...readEnvFileValues(envFile) }),
          message:
            input.backend === 'mysql'
              ? 'MySQL 连接验证通过，已写入 .env 并切换数据库'
              : 'SQLite 配置已写入 .env 并切换数据库',
        },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  /** 系统初始化：仅在尚无用户且未初始化时可用。 */
  app.post(
    '/api/v1/system/init',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const settings = await db.getSystemSettings();
      if ((await initState.isInitialized()) || settings.initialized || (await db.countUsers()) > 0) {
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
      let passwordHash: string;
      try {
        passwordHash = await hashPassword(input.password);
      } catch (err) {
        if (err instanceof ScryptOverloadError) {
          return reply.status(503).send({
            error: { code: 'SERVICE_BUSY', message: err.message, requestId: req.id },
          });
        }
        throw err;
      }

      /**
       * 原子地「抢锁 + 建管理员 + 写设置」。
       *
       * 过去是「先查 `countUsers() > 0`，再 `createUser`」，两步之间有 await：
       * 两个并发请求**都**可能查到「还没有用户」，于是**创建出两个管理员**，
       * 各自拿到一个管理员会话。
       *
       * 现在改成：事务里用**条件更新**抢 `system.initialized` 这把锁，
       * 抢不到就 409。锁与建用户在同一个事务里 —— 要么都成，要么都不成，
       * 不会出现「标记了已初始化却没建出管理员」的卡死状态。
       */
      const currentYear = Number(
        new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }).slice(0, 4),
      );
      const seedYears = Array.from(
        new Set([
          ...(Array.isArray(settings.defaultYears) ? settings.defaultYears : []),
          currentYear,
          currentYear + 1,
        ]),
      )
        .filter((year) => Number.isInteger(year) && year >= 1900 && year <= 2100)
        .sort((a, b) => a - b);

      let user: PublicUser;
      let nextSettings: SystemSettings;
      let seedReport: SeedInitReport;
      try {
        const outcome = await db.transaction(async () => {
          const claimed = await db.claimInitialization('system-init');
          if (!claimed) return null;
          const created = await db.createUser({
            id: userId,
            username: input.username,
            email: input.email.toLowerCase(),
            passwordHash,
            role: 'admin',
            status: 'active',
          });
          const saved = await db.saveSystemSettings(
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
            created.id,
          );
          // 第 4 页完整初始化：把运行所需的种子内容（法定节假日/黄历/星座运势 +
          // 静态种子校验）与管理员/设置写入同一个事务，任一步失败整体回滚。
          const seeded = await seedInitialData(db, seedYears);
          return { created, saved, seeded };
        });
        if (!outcome) {
          return reply.status(409).send({
            error: {
              code: 'ALREADY_INITIALIZED',
              message: '系统已完成初始化，如需修改请使用管理员账号登录后台',
              requestId: req.id,
            },
          });
        }
        user = outcome.created;
        nextSettings = outcome.saved;
        seedReport = outcome.seeded;
      } catch (err) {
        // 事务回滚了：初始化没有发生，可以安全地让调用方重试。
        req.log.error({ err }, '系统初始化失败，事务已回滚');
        return reply.status(500).send({
          error: {
            code: 'INIT_FAILED',
            message: '初始化失败，操作已回滚，请检查服务端日志后重试',
            requestId: req.id,
          },
        });
      }

      // 初始化完成：在 .env 写入 is_initialized=true，并立即解除「未初始化」门禁。
      initState.markInitialized();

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
        data: { user, settings: nextSettings, seed: seedReport },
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
      if (!(await initState.isInitialized()) && !settings.initialized && (await db.countUsers()) === 0) {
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

      let passwordHash: string;
      try {
        passwordHash = await hashPassword(password);
      } catch (err) {
        if (err instanceof ScryptOverloadError) {
          return reply.status(503).send({
            error: { code: 'SERVICE_BUSY', message: err.message, requestId: req.id },
          });
        }
        throw err;
      }
      const user = await db.createUser({
        id: randomUUID(),
        username,
        email: normalizedEmail,
        passwordHash,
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
      const loginKey = login.trim().toLowerCase();
      const now = Date.now();
      const failure = getLoginFailure(loginKey, now);
      if (failure && failure.blockedUntil > now) {
        const retryAfterSec = Math.ceil((failure.blockedUntil - now) / 1000);
        reply.header('Retry-After', String(retryAfterSec));
        return reply.status(429).send({
          error: {
            code: 'TOO_MANY_ATTEMPTS',
            message: '登录失败次数过多，请稍后再试',
            requestId: req.id,
          },
        });
      }
      const user =
        (await db.getUserByLogin(login)) ?? (await db.getUserByLogin(login.toLowerCase()));

      let passwordOk = false;
      try {
        if (user) {
          passwordOk = await verifyPassword(password, user.passwordHash);
        } else {
          // 用户不存在时也要跑一次等价哈希：否则「用户不存在」比「密码错」
          // 快几十毫秒，响应时间差就是用户枚举的旁路。
          await dummyVerify(password);
        }
      } catch (err) {
        if (err instanceof ScryptOverloadError) {
          return reply.status(503).send({
            error: { code: 'SERVICE_BUSY', message: err.message, requestId: req.id },
          });
        }
        throw err;
      }

      if (!user || !passwordOk) {
        recordLoginFailure(loginKey, Date.now());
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

      // 登录成功：清掉这个账号的失败计数。
      clearLoginFailures(loginKey);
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

  /**
   * 修改**自己**的密码。
   *
   * 为什么必须有这个接口：没有它，密码泄露之后只能靠管理员改库；
   * 而管理员改密码的接口本身在早期版本里也不存在——
   * 结果就是「一旦泄露，除了手工改库没有任何出路」。
   *
   * 改完立刻吊销该用户的**全部**会话（包含当前这次），
   * 免得旧会话继续能用。
   */
  app.post(
    '/api/v1/auth/password',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = await getSessionUser(req, db);
      if (!user) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: '请先登录', requestId: req.id },
        });
      }

      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }

      const record = await db.getUserById(user.id);
      if (!record) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: '账号不存在', requestId: req.id },
        });
      }

      if (!(await verifyPassword(parsed.data.currentPassword, record.passwordHash))) {
        return reply.status(401).send({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: '当前密码不正确',
            requestId: req.id,
          },
        });
      }
      if (parsed.data.currentPassword === parsed.data.newPassword) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: '新密码不能与当前密码相同',
            requestId: req.id,
          },
        });
      }

      let passwordHash: string;
      try {
        passwordHash = await hashPassword(parsed.data.newPassword);
      } catch (err) {
        if (err instanceof ScryptOverloadError) {
          return reply.status(503).send({
            error: { code: 'SERVICE_BUSY', message: err.message, requestId: req.id },
          });
        }
        throw err;
      }

      await db.setUserPassword(user.id, passwordHash);
      // 改密码后旧会话全部失效（含当前这次），重新登录。
      await db.deleteSessionsByUser(user.id);
      clearSessionCookie(reply);
      await db.insertAuditLog({
        id: randomUUID(),
        actorId: user.id,
        actorName: user.username,
        action: 'auth.password_changed',
        targetType: 'user',
        targetId: user.id,
        detail: '用户修改了自己的密码，已吊销全部会话',
      });

      reply.header('Cache-Control', 'no-store');
      return {
        data: { ok: true, reauthRequired: true },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );
}
