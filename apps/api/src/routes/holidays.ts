import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { memo } from '../lib/cache.js';
import { resolveYearDays } from '../lib/calendar.js';
import type { Day } from '@holiday/shared';

export const holidaysQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100),
});

export interface HolidayRange {
  name: string;
  start: string;
  end: string;
  days: number;
  legalDays: number;
  hasMakeupWork: boolean;
}

/**
 * 把某年的日序列聚合成假期区段。
 *
 * `hasMakeupWork` 表示「这一段假期是否伴随调休补班」：补班日（如国庆后的
 * 10 月 10 日周六上班）本身不在放假区间内，不能只按区间内的日期去查。
 * 解析公告时会把补班日所属假期写进 `notes`（`调休补班（国庆节）`），
 * 优先按归属匹配；旧数据没有归属信息时退回「最近一段假期（15 天内）」。
 */
export function aggregateHolidays(days: Day[]): HolidayRange[] {
  const inRange = days.filter((d) => (d.isLegalHoliday || d.isObservedOff) && d.holidayName);
  const makeupDays = days.filter((d) => d.isMakeupWork);
  const ranges: HolidayRange[] = [];

  for (const day of inRange) {
    const last = ranges[ranges.length - 1];
    const adjacent =
      last !== undefined &&
      last.name === day.holidayName &&
      daysBetween(last.end, day.date) === 1;

    if (last && adjacent) {
      last.end = day.date;
      last.days += 1;
      if (day.isLegalHoliday) last.legalDays += 1;
      continue;
    }

    ranges.push({
      name: day.holidayName ?? '法定节假日',
      start: day.date,
      end: day.date,
      days: 1,
      legalDays: day.isLegalHoliday ? 1 : 0,
      hasMakeupWork: false,
    });
  }

  const gapToRange = (date: string, range: HolidayRange): number =>
    date < range.start
      ? daysBetween(date, range.start)
      : date > range.end
        ? daysBetween(range.end, date)
        : 0;

  for (const makeup of makeupDays) {
    const owner = /调休补班（([^）]+)）/.exec(makeup.notes ?? '')?.[1] ?? null;
    if (owner) {
      let bestIndex = -1;
      let bestGap = Number.POSITIVE_INFINITY;
      for (let i = 0; i < ranges.length; i++) {
        const range = ranges[i]!;
        if (range.name !== owner) continue;
        const gap = gapToRange(makeup.date, range);
        if (gap < bestGap) {
          bestGap = gap;
          bestIndex = i;
        }
      }
      if (bestIndex >= 0) {
        ranges[bestIndex]!.hasMakeupWork = true;
        continue;
      }
    }
    // 旧数据没有归属信息：退回最近一段假期（窗口 15 天内）。
    const MAX_MAKEUP_GAP_DAYS = 15;
    let bestIndex = -1;
    let bestGap = Number.POSITIVE_INFINITY;
    for (let i = 0; i < ranges.length; i++) {
      const gap = gapToRange(makeup.date, ranges[i]!);
      if (gap < bestGap) {
        bestGap = gap;
        bestIndex = i;
      }
    }
    if (bestIndex >= 0 && bestGap <= MAX_MAKEUP_GAP_DAYS) {
      ranges[bestIndex]!.hasMakeupWork = true;
    }
  }

  return ranges;
}

function daysBetween(a: string, b: string): number {
  const toTime = (s: string): number => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toTime(b) - toTime(a)) / 86_400_000);
}

export default async function holidaysRoutes(
  app: FastifyInstance,
  opts: { db: DataStore; scope: string },
): Promise<void> {
  const { db, scope } = opts;

  app.get('/api/v1/holidays', async (req, reply) => {
    const parsed = holidaysQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const year = parsed.data.year;

    const cached = await memo(scope, `holidays:${year}`, 3600, async () => {
      const { days, fromDatabase } = await resolveYearDays(db, year);
      const source = days.some((d) => d.source === 'official')
        ? ('official' as const)
        : days.some((d) => d.source === 'manual')
          ? ('manual' as const)
          : ('computed' as const);
      return {
        year,
        holidays: aggregateHolidays(days),
        makeupWorkDays: days.filter((d) => d.isMakeupWork).map((d) => d.date),
        fromDatabase,
        source,
      };
    });
    const { source, ...data } = cached;

    const response = {
      data,
      meta: { source, generatedAt: new Date().toISOString() },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return response;
  });

  app.get('/api/v1/holidays/meta', async (req, reply) => {
    const meta = await memo(scope, 'holidays-meta', 86400, () => db.getAllHolidaysMeta());
    const response = {
      data: meta,
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=2592000');
    return response;
  });

  app.get<{ Params: { id: string } }>('/api/v1/holidays/meta/:id', async (req, reply) => {
    const meta = await db.getHolidaysMeta(req.params.id);
    if (!meta) {
      return reply.status(404).send({
        error: {
          code: 'NOT_FOUND',
          message: '节日不存在',
          requestId: req.id,
        },
      });
    }
    const response = {
      data: meta,
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=2592000');
    return response;
  });
}
