import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import etag from '@fastify/etag';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import healthRoutes from './routes/health.js';
import daysRoutes from './routes/days.js';
import almanacRoutes from './routes/almanac.js';
import horoscopeRoutes from './routes/horoscope.js';
import holidaysRoutes from './routes/holidays.js';
import payRoutes from './routes/pay.js';
import pensionRoutes from './routes/pension.js';
import scheduleRoutes from './routes/schedule.js';
import timetableRoutes from './routes/timetable.js';
import subjectRoutes from './routes/subjects.js';
import calendarRoutes from './routes/calendar.js';
import solarTermRoutes from './routes/solarTerms.js';
import zodiacRoutes from './routes/zodiac.js';
import leadsRoutes from './routes/leads.js';
import openapiRoutes from './routes/openapi.js';
import exportRoutes from './routes/export.js';
import adminRoutes from './routes/admin.js';
import proxyRoutes from './routes/proxy.js';
import authRoutes from './routes/auth.js';
import tokenRoutes from './routes/tokens.js';
import { loadApiKeys, hasValidKey, resolveCredential, tokenKindsFor, type ApiKeyRecord } from './lib/auth.js';
import type { DataStore } from '@holiday/db';
import { acquireStore, type DbHandle } from './lib/db.js';
import { registerNextSite } from './lib/nextSite.js';
import { createInitState } from './lib/initState.js';
import { installGracefulShutdown } from './lib/shutdown.js';
import { applySecurityHeadersToReply } from './lib/securityHeaders.js';
import { registerMcp } from './lib/mcp.js';
import type { HostResolver, UpstreamFetcher } from './routes/proxy.js';
import { DEFAULT_PORT } from '@holiday/shared/port';

/** 限流档位与分桶规则见 `lib/rateLimits.ts`（后台接口也要用这些数字）。 */
export {
  ANONYMOUS_RATE_LIMIT,
  KEYED_RATE_LIMIT,
  SITE_RATE_LIMIT,
  MCP_RATE_LIMIT,
  classifyRateLimit,
  type RateLimitClass,
} from './lib/rateLimits.js';

import {
  ANONYMOUS_RATE_LIMIT,
  KEYED_RATE_LIMIT,
  SITE_RATE_LIMIT,
  MCP_RATE_LIMIT,
  classifyRateLimit,
} from './lib/rateLimits.js';

/**
 * CORS 允许的来源。
 *
 * ## 默认**不允许**跨域
 *
 * 过去未配置 `CORS_ORIGINS` 时返回 `true`（反射任意 Origin）。
 * 本站是**同源**部署（站点与 API 同一个端口），默认并不需要跨域；
 * 而「反射任意来源」意味着：将来任何人把 `credentials` 打开、
 * 或把 Cookie 的 `SameSite` 改成 `None`，立刻变成账号接管。
 *
 * 所以默认关闭跨域：想要跨域调用（第三方嵌入等）显式配 `CORS_ORIGINS`；
 * `CORS_ORIGINS=*` 可以恢复旧行为。
 */
function corsOrigins(): string[] | true | false {
  const raw = process.env.CORS_ORIGINS;
  if (!raw) return false;
  const list = raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
  // `*` 表示「允许任意来源」（旧行为）。
  if (list.includes('*')) return true;
  return list.length > 0 ? list : false;
}

export interface ServerOptions {
  apiKeys?: ApiKeyRecord[];
  serverUrl?: string;
  webAppDir?: string | null;
  /** 强制使用 SQLite（测试/离线场景）；不传则按环境变量自动选择 MySQL 或 SQLite。 */
  useSqlite?: boolean;
  /**
   * 初始化状态持久化的 `.env` 文件路径（初始化成功写入 `is_initialized=true`）。
   * 仅入口启动时传入；测试不传，避免污染仓库的 `.env`。
   */
  envFile?: string | null;
  /** `.env.example` 模板路径；缺省取 `.env` 同级的 `.env.example`。 */
  envExampleFile?: string | null;
  /**
   * 信任哪些反代（`false` / `true` / IP 列表 / 跳数函数）。
   * 不传则读 `TRUST_PROXY` 环境变量，默认**不信任**。
   */
  trustProxy?: TrustProxySetting;
  /** 代理的 DNS 解析器（测试可注入桩）。 */
  resolveHost?: HostResolver;
  /** 代理实际发起上游请求的函数（测试可注入桩）。 */
  fetchUpstream?: UpstreamFetcher;
}

/**
 * 解析 `TRUST_PROXY`。
 *
 * ## 为什么需要它
 *
 * Fastify 默认 `trustProxy: false`，此时 `req.ip` 就是 TCP 对端地址。
 * 于是：
 *
 * - **反代之后**（nginx / CDN / 云负载均衡）：所有请求的 `req.ip` 都是反代自己的地址，
 *   全站共用一个限流桶 —— 一个攻击者就能让所有人 429；
 * - 但**不能**无脑打开 `trustProxy: true`：那样 `X-Forwarded-For` 成了客户端可控，
 *   每次请求换一个 XFF 就能拿到全新限流桶，限流直接失效。
 *
 * 所以做成显式配置，默认关闭：
 * - 未设置 / `false` → 不信任（直连部署的默认选择）
 * - `true` → 信任所有（只有当服务确实只暴露给可信反代时才用）
 * - 一个数字 → 信任前 N 跳
 * - 一串 IP / CIDR → 只信任这些来源
 */
/** 反代信任配置的形状（与 Fastify 的 `trustProxy` 选项一致）。 */
export type TrustProxySetting = boolean | string | string[] | ((address: string, hop: number) => boolean);

export function parseTrustProxy(value: string | undefined): TrustProxySetting {
  if (value === undefined) return false;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || trimmed === 'false' || trimmed === 'off' || trimmed === '0') return false;
  if (trimmed === 'true' || trimmed === 'on') return true;
  if (/^\d+$/.test(trimmed)) {
    // Fastify v5 不再接受数字形式，用等价的函数：信任前 N 跳。
    const hops = Number(trimmed);
    return (_address: string, hop: number) => hop < hops;
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** 反代配置（供限流与日志判断真实来源 IP）。 */
export const TRUST_PROXY = parseTrustProxy(process.env.TRUST_PROXY);

/**
 * 可热切换目标的 DataStore 代理。
 *
 * 初始化向导第一页保存数据库配置后需要立即切换到新库继续完成初始化
 * （管理员 / 站点设置写入新库）；路由注册时持有的是这个代理，切换底层句柄
 * 之后所有已注册路由自动使用新库。
 */
function createSwappableStore(getTarget: () => DataStore): DataStore {
  return new Proxy({} as DataStore, {
    get(_target, prop) {
      const current = getTarget();
      const value = Reflect.get(current, prop, current);
      return typeof value === 'function' ? value.bind(current) : value;
    },
  });
}

export async function buildServer(dbPath: string, options: ServerOptions = {}) {
  const apiKeys = options.apiKeys ?? loadApiKeys();
  const env = options.useSqlite ? { ...process.env, DB_BACKEND: 'sqlite' } : process.env;
  // 测试默认使用 SQLite；生产只要配置了 MYSQL_URL / MYSQL_HOST 即走 MySQL。
  let activeHandle: DbHandle = await acquireStore(dbPath, env);
  const store = createSwappableStore(() => activeHandle.store);
  const scope = activeHandle.scope;

  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
    disableRequestLogging: false,
    // 只有显式配了 TRUST_PROXY 才信任反代传来的 X-Forwarded-For / X-Forwarded-Proto。
    trustProxy: options.trustProxy ?? TRUST_PROXY,
  });

  // 把数据句柄挂到 app 上：测试与运维脚本需要直接建用户、发 Token、查设置，
  // 不必再开一条数据库连接。
  app.decorate('db', store);

  /**
   * 定期清理过期会话。
   *
   * 会话表会随登录次数无限增长，而 `purgeExpiredSessions` 之前**定义了却没人调用**
   * —— 于是过期会话一直堆着，长期保留全部已签发的令牌。
   *
   * 启动时先清一次（把上次运行残留的清掉），之后每小时一次。
   * 定时器在 `onClose` 里清掉，避免它吊住进程。
   */
  const sessionPurgeTimer = setInterval(() => {
    store.purgeExpiredSessions().catch((err: unknown) => {
      app.log.warn({ err }, '清理过期会话失败');
    });
  }, 60 * 60 * 1000);
  // 定时器不该吊住进程（测试里进程要能正常退出）。
  sessionPurgeTimer.unref?.();
  await store.purgeExpiredSessions().catch(() => undefined);

  /**
   * 全局错误处理。
   *
   * 没有它的时候，Fastify 的默认序列化器会把错误的 `message` 原样吐给客户端。
   * 而未捕获异常的 message 里往往带着内部细节：SQL 约束名与表名列名
   * （`SQLITE_CONSTRAINT: UNIQUE constraint failed: users.username`）、
   * 数据库地址（`connect ECONNREFUSED 127.0.0.1:3306`）、文件路径……
   * 这些是给运维看的，不该出现在公网响应里。
   *
   * 规则：
   * - 4xx：客户端的问题，message 可以回传（它由框架或校验器生成，不含内部细节）；
   * - 5xx：一律换成固定文案 + `requestId`，真实原因只进日志。
   *
   * 响应用的是与全站一致的错误信封 `{ error: { code, message, requestId } }`。
   */
  app.setErrorHandler<FastifyError>((err, req, reply) => {
    // 站点渲染的 handler 直接往原始 socket 写响应。若响应已经开始，
    // 再发错误响应会与已写出的字节冲突，只能记日志。
    if (reply.sent || reply.raw.headersSent) {
      req.log.error({ err }, '响应已开始发送，无法返回错误信封');
      return;
    }

    const rawStatus = typeof err.statusCode === 'number' ? err.statusCode : 500;
    const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;
    if (status >= 500) {
      req.log.error({ err, status }, '未捕获异常，已按内部错误处理');
      return reply.status(status).send({
        error: {
          code: 'INTERNAL_ERROR',
          message: '服务器内部错误',
          requestId: req.id,
        },
      });
    }
    // 4xx 是**客户端**的问题（参数不对、没登录、被限流……），不是故障。
    // 记成 error 会把日志刷爆：一次限流洪泛就能灌满几百行堆栈。
    req.log.info({ err, status }, '请求被拒绝');
    return reply.status(status).send({
      error: {
        code: typeof err.code === 'string' ? err.code : 'BAD_REQUEST',
        message: err.message,
        requestId: req.id,
      },
    });
  });

  /** 未命中任何路由时也用同一套错误信封，而不是 Fastify 默认的英文结构。 */
  app.setNotFoundHandler((req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: '接口不存在',
        requestId: req.id,
      },
    });
  });

  /**
   * 切换数据库句柄（初始化向导第一页保存 .env 后调用）。
   * 测试隔离模式（useSqlite）保持固定 SQLite，不切换真实数据库。
   */
  const reconnectStore = async (nextEnv: NodeJS.ProcessEnv): Promise<void> => {
    if (options.useSqlite) return;
    const nextHandle = await acquireStore(dbPath, nextEnv);
    const previous = activeHandle;
    activeHandle = nextHandle;
    try {
      await previous.close();
    } catch (err) {
      app.log.warn({ err }, '关闭旧数据库连接失败');
    }
  };

  app.addHook('onClose', async () => {
    clearInterval(sessionPurgeTimer);
    await activeHandle.close();
  });
  try {
    await registerRoutes(app, store, scope, apiKeys, options, reconnectStore);
  } catch (err) {
    await activeHandle.close();
    throw err;
  }

  return app;
}

async function registerRoutes(
  app: FastifyInstance,
  store: DataStore,
  scope: string,
  apiKeys: ApiKeyRecord[],
  options: ServerOptions,
  reconnectStore: (nextEnv: NodeJS.ProcessEnv) => Promise<void>,
): Promise<void> {

  await app.register(cors, {
    origin: corsOrigins(),
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'If-None-Match'],
    exposedHeaders: [
      'ETag',
      'Cache-Control',
      'X-Request-Id',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
    ],
    maxAge: 86400,
  });  await app.register(etag);

  // 限流额度动态读取系统设置（缓存 5 秒，后台修改后很快生效）。
  let cachedLimits: { anonymous: number; keyed: number; expiresAt: number } | null = null;
  const currentLimits = async () => {
    const now = Date.now();
    if (cachedLimits && cachedLimits.expiresAt > now) return cachedLimits;
    const settings = await store.getSystemSettings();
    cachedLimits = {
      anonymous: settings.anonymousRateLimit || ANONYMOUS_RATE_LIMIT,
      keyed: settings.keyedRateLimit || KEYED_RATE_LIMIT,
      expiresAt: now + 5000,
    };
    return cachedLimits;
  };

  await app.register(rateLimit, {
    max: async (req: unknown, _key: string) => {
      const request = req as Parameters<typeof hasValidKey>[0];
      const klass = classifyRateLimit(request.url);
      if (klass === 'site') return SITE_RATE_LIMIT;
      const cred = await resolveCredential(request, store, apiKeys, tokenKindsFor(klass));
      if (!cred.keyed) {
        if (klass === 'mcp') return MCP_RATE_LIMIT;
        const limits = await currentLimits();
        return limits.anonymous;
      }
      if (klass === 'mcp') return cred.rateLimit > 0 ? cred.rateLimit : KEYED_RATE_LIMIT;
      const limits = await currentLimits();
      return cred.rateLimit > 0 ? cred.rateLimit : limits.keyed;
    },
    timeWindow: '1 minute',
    cache: 10_000,
    keyGenerator: async (req) => {
      const klass = classifyRateLimit(req.url);
      const cred = await resolveCredential(req, store, apiKeys, tokenKindsFor(klass));
      return `${klass}:${cred.keyed ? cred.bucket : `ip:${req.ip}`}`;
    },
    allowList: (req) =>
      req.url.startsWith('/_next/') ||
      req.url.startsWith('/icon') ||
      req.url === '/favicon.ico',
    nameSpace: 'default',
  });

  app.addHook('onRequest', async (req, reply) => {
    const headerVal = req.headers['x-request-id'];
    // 客户端提供的 request-id 会被回显到响应与错误体里，
    // 所以必须校验形状 —— 否则它可以用换行符之类的东西污染响应头，
    // 或者塞一个超长值撑爆日志。
    const requestId =
      typeof headerVal === 'string' && /^[\w-]{1,64}$/.test(headerVal) ? headerVal : randomUUID();
    req.headers['x-request-id'] = requestId;
    reply.header('X-Request-Id', requestId);
    // 安全响应头：API 响应与重定向都会带上（站点页面由 Next 写 raw，
    // 走 `nextSite.ts` 里的 `applySecurityHeadersToRaw`）。
    applySecurityHeadersToReply(reply, req.protocol === 'https');
    const klass = classifyRateLimit(req.url);
    const cred = await resolveCredential(req, store, apiKeys, tokenKindsFor(klass));
    reply.header('X-RateLimit-Class', cred.keyed ? 'keyed' : 'anonymous');
  });

  await app.register(healthRoutes, { db: store });
  await app.register(daysRoutes, { db: store, scope });
  await app.register(almanacRoutes, { db: store });
  await app.register(horoscopeRoutes, { db: store });
  await app.register(holidaysRoutes, { db: store, scope });
  await app.register(payRoutes, { db: store });
  await app.register(pensionRoutes, { db: store });
  await app.register(scheduleRoutes, { db: store });
  await app.register(timetableRoutes);
  await app.register(subjectRoutes);
  await app.register(calendarRoutes, { db: store, scope });
  await app.register(solarTermRoutes, { scope });
  await app.register(zodiacRoutes, { db: store, scope });
  await app.register(leadsRoutes, { db: store });
  await app.register(exportRoutes, { db: store, scope });
  const envFile = options.envFile ?? null;
  const envExampleFile =
    options.envExampleFile ?? (envFile ? join(dirname(envFile), '.env.example') : null);
  const initState = createInitState({
    envFile,
    envExampleFile,
    isDatabaseInitialized: async () => {
      const settings = await store.getSystemSettings();
      return settings.initialized || (await store.countUsers()) > 0;
    },
    onEnvWriteError: (error) => {
      app.log.warn({ err: error }, '按 .env.example 模板写入 .env 失败，已仅在内存中生效');
    },
  });
  await app.register(authRoutes, {
    db: store,
    initState,
    envFile,
    envExampleFile,
    reconnectStore,
  });
  await app.register(tokenRoutes, { db: store });
  await app.register(adminRoutes, { db: store, apiKeys, scope, envFile, envExampleFile });
  await app.register(proxyRoutes, {
    apiKeys,
    resolveHost: options.resolveHost,
    fetchUpstream: options.fetchUpstream,
    db: store,
  });
  await app.register(openapiRoutes, {
    apiKeysConfigured: apiKeys.length > 0,
    serverUrl:
      options.serverUrl ??
      process.env.PUBLIC_API_URL ??
      `http://localhost:${process.env.PORT ?? DEFAULT_PORT}`,
  });

  await registerMcp(app, { db: store, apiKeys });

  if (options.webAppDir) {
    await registerNextSite(app, { dir: options.webAppDir, initState });
  }
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    const entryUrl = pathToFileURL(process.argv[1]).href;
    const selfUrl = new URL(import.meta.url).href;
    return entryUrl === selfUrl;
  } catch {
    return process.argv[1].endsWith('server.js');
  }
}

if (isMainModule()) {
  // 入口启动时自动加载仓库根 .env（测试/模块导入不会触发）。
  const envFile = join(process.cwd(), '.env');
  try {
    if (existsSync(envFile)) process.loadEnvFile(envFile);
  } catch {
    // .env 不存在或无法解析时忽略，仍可使用进程环境变量
  }
  const dbPath = process.env.DB_PATH ?? join(process.cwd(), 'data/holiday.db');
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  const host = process.env.HOST ?? '0.0.0.0';
  const webAppDir = process.env.WEB_APP_DIR === '' ? null : process.env.WEB_APP_DIR ?? join(process.cwd(), 'apps', 'web');
  // 站点与 API 同在一个进程里，Next 的服务端取数要打回本进程的 API 路由。
  // 这个基址必须是**运行期**的：改 PORT 部署时（`PORT=8080 ./scripts/api.sh`），
  // 站点不该继续去连构建期写死的 3856——那会让所有取数页静默 404。
  // 显式配了 API_BASE_URL 的以配置为准（比如 API 分进程部署）。
  process.env.PORT = String(port);
  process.env.API_BASE_URL ??= `http://127.0.0.1:${port}`;
  buildServer(dbPath, { webAppDir, envFile })
    .then(async (app) => {
      try {
        await app.listen({ port, host });
      } catch (err) {
        console.error(err);
        process.exit(1);
      }
      // 停机能优雅收尾：等在途请求结束、关数据库句柄，而不是被信号硬杀。
      installGracefulShutdown(app);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
