import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import etag from '@fastify/etag';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import healthRoutes from './routes/health.js';
import daysRoutes from './routes/days.js';
import almanacRoutes from './routes/almanac.js';
import horoscopeRoutes from './routes/horoscope.js';
import holidaysRoutes from './routes/holidays.js';
import payRoutes from './routes/pay.js';

export async function buildServer(dbPath: string) {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
  });

  await app.register(cors, { origin: false });
  await app.register(etag);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    cache: 10_000,
  });

  app.addHook('onRequest', async (req, reply) => {
    const headerVal = req.headers['x-request-id'];
    const requestId = typeof headerVal === 'string' && headerVal.length > 0 ? headerVal : randomUUID();
    req.headers['x-request-id'] = requestId;
    reply.header('X-Request-Id', requestId);
  });

  await app.register(healthRoutes);
  await app.register(daysRoutes, { dbPath });
  await app.register(almanacRoutes, { dbPath });
  await app.register(horoscopeRoutes, { dbPath });
  await app.register(holidaysRoutes, { dbPath });
  await app.register(payRoutes, { dbPath });

  return app;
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
  const dbPath = process.env.DB_PATH ?? join(process.cwd(), 'data/holiday.db');
  const port = Number(process.env.PORT ?? 4000);
  const host = process.env.HOST ?? '0.0.0.0';
  buildServer(dbPath).then((app) => {
    app.listen({ port, host }).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  });
}
