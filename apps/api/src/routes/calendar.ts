import type { FastifyInstance } from 'fastify';
import {
  calendarDayQuerySchema,
  calendarQuerySchema,
  lunarQuerySchema,
} from '../schemas/calendar.js';
import type { DataStore } from '@holiday/db';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { memo } from '../lib/cache.js';
import { buildCalendarDay, buildCalendarMonth, buildCalendarYear } from '../lib/calendar.js';
import { generateDaysForYear } from '@holiday/shared/holiday-rules';
import {
  getAlmanacDetail,
  getLunarDateInfo,
  getSolarTermsOfYear,
  isSupportedLunarYear,
} from '@holiday/shared/lunar';
import { dateRange } from '@holiday/shared';
import type { Source } from '@holiday/shared';

function todayInShanghai(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

function resolveSource(days: ReadonlyArray<{ source: Source }>): Source {
  if (days.some((d) => d.source === 'official')) return 'official';
  if (days.some((d) => d.source === 'manual')) return 'manual';
  return 'computed';
}

export default async function calendarRoutes(
  app: FastifyInstance,
  opts: { db: DataStore; scope: string },
): Promise<void> {
  const { db, scope } = opts;

  app.get('/api/v1/calendar', async (req, reply) => {
    const parsed = calendarQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }

    const { year, month } = parsed.data;

    if (year === undefined) {
      const today = todayInShanghai();
      const todayYear = Number(today.slice(0, 4));
      const todayMonth = Number(today.slice(5, 7));
      const data = await memo(scope, `calendar:month:${todayYear}:${todayMonth}`, 300, () =>
        buildCalendarMonth(db, todayYear, todayMonth),
      );
      const response = {
        data: { year: todayYear, month: todayMonth, ...data },
        meta: {
          source: resolveSource(data.days),
          generatedAt: new Date().toISOString(),
        },
      };
      const etag = computeEtag(response);
      if (isEtagMatch(req.headers['if-none-match'], etag)) {
        return reply.code(304).send();
      }
      reply.header('ETag', etag);
      reply.header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
      return response;
    }

    if (!isSupportedLunarYear(year)) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_YEAR',
          message: `年份需在 1900–2100 之间，收到 ${year}`,
          requestId: req.id,
        },
      });
    }

    const key = month === undefined ? `calendar:year:${year}` : `calendar:month:${year}:${month}`;
    const data = await memo(scope, key, 3600, async () =>
      month === undefined
        ? { ...(await buildCalendarYear(db, year)), year, month: null }
        : { ...(await buildCalendarMonth(db, year, month)), year, month },
    );

    const response = {
      data,
      meta: {
        source: resolveSource(data.days),
        generatedAt: new Date().toISOString(),
      },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return response;
  });

  app.get('/api/v1/calendar/day', async (req, reply) => {
    const parsed = calendarDayQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const date = parsed.data.date;
    const year = Number(date.slice(0, 4));
    if (!isSupportedLunarYear(year)) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_YEAR',
          message: `年份需在 1900–2100 之间，收到 ${year}`,
          requestId: req.id,
        },
      });
    }

    let payload: {
      date: string;
      day: ReturnType<typeof buildCalendarDay>;
      almanac: ReturnType<typeof getAlmanacDetail>;
    };
    try {
      const stored = await db.getDayByDate(date);
      let dayRow = stored;
      let fromDatabase = stored !== null;
      if (!dayRow) {
        dayRow = generateDaysForYear(year).find((d) => d.date === date) ?? null;
        fromDatabase = false;
      }
      if (!dayRow) {
        return reply.status(404).send({
          error: { code: 'NOT_FOUND', message: '该日期不存在', requestId: req.id },
        });
      }
      const terms = getSolarTermsOfYear(year);
      const termMap = new Map(terms.map((t) => [t.date, t.name] as const));
      const day = buildCalendarDay(dayRow, fromDatabase, termMap);
      payload = { date, day, almanac: getAlmanacDetail(date) };
    } catch (err) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DATE',
          message: err instanceof Error ? err.message : '日期无效',
          requestId: req.id,
        },
      });
    }

    const response = {
      data: payload,
      meta: { source: payload.day.source, generatedAt: new Date().toISOString() },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return response;
  });

  app.get('/api/v1/lunar', async (req, reply) => {
    const parsed = lunarQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const { date, from, to } = parsed.data;

    let dates: string[];
    if (date) {
      dates = [date];
    } else if (from && to) {
      const daySpan = Math.round(
        (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000,
      );
      if (!Number.isFinite(daySpan) || daySpan < 0 || daySpan + 1 > 366) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_RANGE',
            message: '范围必须在 1-366 天',
            requestId: req.id,
          },
        });
      }
      dates = dateRange(from, to);
    } else {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: '需要 date，或同时提供 from 与 to',
          requestId: req.id,
        },
      });
    }

    let items: ReturnType<typeof getLunarDateInfo>[];
    try {
      items = dates.map((d) => getLunarDateInfo(d));
    } catch (err) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DATE',
          message: err instanceof Error ? err.message : '日期无效',
          requestId: req.id,
        },
      });
    }

    const response = {
      data: items,
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return response;
  });
}
