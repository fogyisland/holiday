import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { almanacQuerySchema } from '../schemas/almanac.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { isSupportedLunarYear } from '@holiday/shared/lunar';
import { generateAlmanacRow } from '@holiday/shared/almanac';
import { dateRange } from '@holiday/shared';

/** 单次查询允许的最大天数。 */
const MAX_RANGE_DAYS = 366;

export default async function almanacRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  app.get('/api/v1/almanac', async (req, reply) => {
    const parsed = almanacQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const params = parsed.data;
    const start = params.date ?? params.from!;
    const end = params.date ?? params.to!;

    const daySpan = Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000,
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
    const startYear = Number(start.slice(0, 4));
    const endYear = Number(end.slice(0, 4));
    if (!isSupportedLunarYear(startYear) || !isSupportedLunarYear(endYear)) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_YEAR',
          message: `年份需在 1900–2100 之间，收到 ${startYear}–${endYear}`,
          requestId: req.id,
        },
      });
    }

    // 数据库里没有的日期按需现算（与采集器共用同一个生成器），
    // 避免未采集年份（如 2028）返回空数组让调用方误以为「没有黄历」。
    const stored = await db.getAlmanacRange(start, end);
    const byDate = new Map(stored.map((item) => [item.date, item] as const));
    const items = dateRange(start, end).map((date) => byDate.get(date) ?? generateAlmanacRow(date));

    const response = {
      data: items,
      meta: {
        source: items.some((item) => item.source === 'manual') ? ('manual' as const) : ('computed' as const),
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
}
