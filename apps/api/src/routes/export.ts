import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { exportQuerySchema, MAX_RANGE_DAYS } from '../schemas/calendar.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { memo } from '../lib/cache.js';
import { buildCalendarYear, type CalendarDay } from '../lib/calendar.js';
import { dateRange } from '@holiday/shared';
import { isSupportedLunarYear } from '@holiday/shared/lunar';

export default async function exportRoutes(
  app: FastifyInstance,
  opts: { db: DataStore; scope: string },
): Promise<void> {
  const { db, scope } = opts;

  app.get(
    '/api/v1/export/calendar',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = exportQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_QUERY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }
      const { from, to } = parsed.data;

      const daySpan = Math.round(
        (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000,
      );
      if (!Number.isFinite(daySpan) || daySpan < 0 || daySpan + 1 > MAX_RANGE_DAYS) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_RANGE',
            message: `范围必须在 1-${MAX_RANGE_DAYS} 天`,
            requestId: req.id,
          },
        });
      }
      const dates = dateRange(from, to);
      const fromYear = Number(from.slice(0, 4));
      const toYear = Number(to.slice(0, 4));
      // 万年历（农历/节气）只支持 1900–2100；越界时直接 400，而不是让
      // buildCalendarYear 抛 RangeError 变成未捕获的 500。
      if (!isSupportedLunarYear(fromYear) || !isSupportedLunarYear(toYear)) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_YEAR',
            message: `年份需在 1900–2100 之间，收到 ${fromYear}–${toYear}`,
            requestId: req.id,
          },
        });
      }

      const years = Array.from(new Set(dates.map((d) => d.slice(0, 4)))).sort();
      const collected: CalendarDay[] = [];
      for (const year of years) {
        const built = await memo(scope, `export:year:${year}`, 3600, () =>
          buildCalendarYear(db, Number(year)),
        );
        for (const day of built.days) {
          if (day.date >= from && day.date <= to) collected.push(day);
        }
      }
      collected.sort((a, b) => a.date.localeCompare(b.date));

      const response = {
        data: { from, to, count: collected.length, days: collected },
        meta: {
          source: collected.some((d) => d.source === 'official')
            ? ('official' as const)
            : collected.some((d) => d.source === 'manual')
              ? ('manual' as const)
              : ('computed' as const),
          generatedAt: new Date().toISOString(),
        },
      };
      const etag = computeEtag(response);
      if (isEtagMatch(req.headers['if-none-match'], etag)) {
        return reply.code(304).send();
      }
      reply.header('ETag', etag);
      reply.header('Cache-Control', 'private, s-maxage=600');
      return response;
    },
  );
}
