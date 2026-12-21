import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { daysQuerySchema } from '../schemas/day.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { memo } from '../lib/cache.js';
import { resolveDaysRange, resolveYearDays } from '../lib/calendar.js';
import { generateDaysForYear } from '@holiday/shared/holiday-rules';
import { isSupportedLunarYear } from '@holiday/shared/lunar';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** 今天的日期（Asia/Shanghai）。 */
function todayInShanghai(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

/** 某天是周几（0 = 周日）。用 UTC 午夜避免时区偏移把日期挪走。 */
function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** 一批日子的整体来源：含官方公告即为 official。 */
function resolveDaysSource(days: ReadonlyArray<{ source: string }>): 'official' | 'computed' | 'manual' {
  if (days.some((d) => d.source === 'official')) return 'official';
  if (days.some((d) => d.source === 'manual')) return 'manual';
  return 'computed';
}

export default async function daysRoutes(
  app: FastifyInstance,
  opts: { db: DataStore; scope: string },
): Promise<void> {
  const { db, scope } = opts;

  app.get('/api/v1/days/today', async (req, reply) => {
    const today = todayInShanghai();
    const todayYear = Number(today.slice(0, 4));
    // 数据库里没有今天（未采集年份）时，用规则引擎兜底，而不是 503 让首页整块消失。
    const stored = await db.getDayByDate(today);
    const day = stored ?? generateDaysForYear(todayYear).find((d) => d.date === today) ?? null;
    if (!day) {
      return reply.status(503).send({
        error: {
          code: 'NO_DATA',
          message: '今日数据尚未生成',
          requestId: req.id,
        },
      });
    }
    const storedNext = await db.getNextLegalHoliday(today);
    const nextHoliday =
      storedNext ??
      generateDaysForYear(todayYear).find((d) => d.date > today && d.isLegalHoliday) ??
      generateDaysForYear(todayYear + 1).find((d) => d.isLegalHoliday) ??
      null;

    const response = {
      data: {
        ...day,
        weekday: WEEKDAYS[weekdayOf(today)] ?? 'Unknown',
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
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return response;
  });

  app.get('/api/v1/days', async (req, reply) => {
    const parsed = daysQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '查询参数无效',
          requestId: req.id,
        },
      });
    }
    const params = parsed.data;

    if (params.from || params.to) {
      if (!params.from || !params.to) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_QUERY',
            message: '区间查询需要同时提供 from 与 to',
            requestId: req.id,
          },
        });
      }
      if (params.from > params.to) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_QUERY',
            message: 'from 不能晚于 to',
            requestId: req.id,
          },
        });
      }
      const daySpan = Math.round(
        (Date.parse(`${params.to}T00:00:00Z`) - Date.parse(`${params.from}T00:00:00Z`)) / 86_400_000,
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
      const fromYear = Number(params.from.slice(0, 4));
      const toYear = Number(params.to.slice(0, 4));
      // 规则引擎兜底依赖 lunar-javascript（1900–2100）；越界直接 400，避免 500。
      if (!isSupportedLunarYear(fromYear) || !isSupportedLunarYear(toYear)) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_YEAR',
            message: `年份需在 1900–2100 之间，收到 ${fromYear}–${toYear}`,
            requestId: req.id,
          },
        });
      }
      const rangeKey = `days:${params.from}..${params.to}`;
      const { days } = await memo(scope, rangeKey, 3600, () =>
        resolveDaysRange(db, params.from as string, params.to as string),
      );
      const etag = computeEtag(days);
      if (isEtagMatch(req.headers['if-none-match'], etag)) {
        return reply.code(304).send();
      }
      reply.header('ETag', etag);
      reply.header('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return {
        data: days,
        meta: { source: resolveDaysSource(days), generatedAt: new Date().toISOString() },
      };
    }

    const year = params.year ?? Number(todayInShanghai().slice(0, 4));
    const { days } = await memo(scope, `days:${year}`, 3600, () => resolveYearDays(db, year));

    const etag = computeEtag(days);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return {
      data: days,
      meta: { source: resolveDaysSource(days), generatedAt: new Date().toISOString() },
    };
  });
}

function diffDays(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00+08:00`).getTime();
  const b = new Date(`${to}T00:00:00+08:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}
