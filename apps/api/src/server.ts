import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import etag from '@fastify/etag';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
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
import { loadApiKeys, hasValidKey, resolveCredential, type ApiKeyRecord } from './lib/auth.js';
import { acquireStore } from './lib/db.js';
import { registerNextSite } from './lib/nextSite.js';
import { registerMcp } from './lib/mcp.js';
import type { HostResolver } from './routes/proxy.js';
import { DEFAULT_PORT } from '@holiday/shared/port';

/** 匿名调用 API 的频次上限（次/分钟）。 */
const ANONYMOUS_RATE_LIMIT = 120;
/** 带有效 Key 的调用上限（次/分钟）。 */
const KEYED_RATE_LIMIT = 600;
/** 站点页面与静态资源的频次上限——比 API 宽松得多。 */
const SITE_RATE_LIMIT = 600;

function corsOrigins(): string[] | true {
  const raw = process.env.CORS_ORIGINS;
  if (!raw) return true;
  const list = raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
  return list.length > 0 ? list : true;
}

export interface ServerOptions {
  apiKeys?: ApiKeyRecord[];
  serverUrl?: string;
  webAppDir?: string | null;
  resolveHost?: HostResolver;
  /** 强制使用 SQLite（测试/离线场景）；不传则按环境变量自动选择 MySQL 或 SQLite。 */
  useSqlite?: boolean;
}

export async function buildServer(dbPath: string, options: ServerOptions = {}) {
  const apiKeys = options.apiKeys ?? loadApiKeys();
  const env = options.useSqlite ? { ...process.env, DB_BACKEND: 'sqlite' } : process.env;
  // 测试默认使用 SQLite；生产只要配置了 MYSQL_URL / MYSQL_HOST 即走 MySQL。
  const handle = await acquireStore(dbPath, env);

  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
    disableRequestLogging: false,
  });

  app.addHook('onClose', async () => {
    await handle.close();
  });
  try {
    await registerRoutes(app, handle, apiKeys, options);
  } catch (err) {
    await handle.close();
    throw err;
  }

  return app;
}

async function registerRoutes(
  app: FastifyInstance,
  handle: Awaited<ReturnType<typeof acquireStore>>,
  apiKeys: ApiKeyRecord[],
  options: ServerOptions,
): Promise<void> {
  const { store, scope } = handle;

  await app.register(cors, {
    origin: corsOrigins(),
    credentials: false,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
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
  });
  await app.register(etag);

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
    max: async (req: unknown, key: string) => {
      if (!key.startsWith('api:')) return SITE_RATE_LIMIT;
      const request = req as Parameters<typeof hasValidKey>[0];
      const cred = await resolveCredential(request, store, apiKeys);
      const limits = await currentLimits();
      if (!cred.keyed) return limits.anonymous;
      return cred.rateLimit > 0 ? cred.rateLimit : limits.keyed;
    },
    timeWindow: '1 minute',
    cache: 10_000,
    keyGenerator: async (req) => {
      const kind = req.url.startsWith('/api/') ? 'api' : 'site';
      const cred = await resolveCredential(req, store, apiKeys);
      return `${kind}:${cred.keyed ? cred.bucket : `ip:${req.ip}`}`;
    },
    allowList: (req) =>
      req.url.startsWith('/_next/') ||
      req.url.startsWith('/icon') ||
      req.url === '/favicon.ico',
    nameSpace: 'default',
  });

  app.addHook('onRequest', async (req, reply) => {
    const headerVal = req.headers['x-request-id'];
    const requestId = typeof headerVal === 'string' && headerVal.length > 0 ? headerVal : randomUUID();
    req.headers['x-request-id'] = requestId;
    reply.header('X-Request-Id', requestId);
    const cred = await resolveCredential(req, store, apiKeys);
    reply.header('X-RateLimit-Class', cred.keyed ? 'keyed' : 'anonymous');
  });

  await app.register(healthRoutes);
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
  await app.register(authRoutes, { db: store });
  await app.register(tokenRoutes, { db: store });
  await app.register(adminRoutes, { db: store, apiKeys, scope });
  await app.register(proxyRoutes, { apiKeys, resolveHost: options.resolveHost, db: store });
  await app.register(openapiRoutes, {
    apiKeysConfigured: apiKeys.length > 0,
    serverUrl:
      options.serverUrl ??
      process.env.PUBLIC_API_URL ??
      `http://localhost:${process.env.PORT ?? DEFAULT_PORT}`,
  });

  await registerMcp(app, { db: store, apiKeys });

  if (options.webAppDir) {
    await registerNextSite(app, { dir: options.webAppDir });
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
  try {
    const envPath = join(process.cwd(), '.env');
    if (existsSync(envPath)) process.loadEnvFile(envPath);
  } catch {
    // .env 不存在或无法解析时忽略，仍可使用进程环境变量
  }
  const dbPath = process.env.DB_PATH ?? join(process.cwd(), 'data/holiday.db');
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  const host = process.env.HOST ?? '0.0.0.0';
  const webAppDir = process.env.WEB_APP_DIR === '' ? null : process.env.WEB_APP_DIR ?? join(process.cwd(), 'apps', 'web');
  buildServer(dbPath, { webAppDir })
    .then((app) => {
      app.listen({ port, host }).catch((err) => {
        console.error(err);
        process.exit(1);
      });
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
