import type { FastifyInstance } from 'fastify';
import { daysQuerySchema } from '../schemas/day.js';
import { computeEtag } from '../lib/etag.js';
import { memo } from '../lib/cache.js';
import { getDb } from '../lib/db.js';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export default async function daysRoutes(
  app: FastifyInstance,
  opts: { dbPath: string }
): Promise<void> {
  const db = getDb(opts.dbPath);

  app.get('/api/v1/days/today', async (req, reply) => {
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: 'Asia/Shanghai',
    });
    const day = db.getDayByDate(today);
    if (!day) {
      return reply.status(503).send({
        error: {
          code: 'NO_DATA',
          message: '今日数据尚未生成',
          requestId: req.id,
        },
      });
    }
    const allFuture = db.getDaysRange(today, '2100-12-31');
    const nextHoliday = allFuture.find((d) => d.isLegalHoliday) ?? null;

    const response = {
      data: {
        ...day,
        weekday:
          WEEKDAYS[
            new Date(`${today}T00:00:00+08:00`).getUTCDay()
          ] ?? 'Unknown',
        nextHoliday: nextHoliday
          ? {
              date: nextHoliday.date,
              name: nextHoliday.holidayName ?? '法定节假日',
              daysUntil: diffDays(today, nextHoliday.date),
            }
          : null,
      },
      meta: {
        source: day.source,
        generatedAt: new Date().toISOString(),
      },
    };

    const etag = computeEtag(response);
    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header(
      'Cache-Control',
      'public, s-maxage=300, stale-while-revalidate=3600'
    );
    return response;
  });

  app.get('/api/v1/days', async (req, reply) => {
    const params = daysQuerySchema.parse(req.query);
    const year = params.year ?? new Date().getFullYear();
    const days = memo(`days:${year}`, 3600, () => db.getDaysByYear(year));

    const etag = computeEtag(days);
    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header(
      'Cache-Control',
      'public, s-maxage=86400, stale-while-revalidate=604800'
    );
    return {
      data: days,
      meta: { source: 'computed', generatedAt: new Date().toISOString() },
    };
  });
}

function diffDays(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00+08:00`).getTime();
  const b = new Date(`${to}T00:00:00+08:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}