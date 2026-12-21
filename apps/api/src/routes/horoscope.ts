import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { horoscopeQuerySchema } from '../schemas/horoscope.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { isSupportedLunarYear } from '@holiday/shared/lunar';
import { generateHoroscope } from '@holiday/shared/horoscope';

export default async function horoscopeRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  app.get('/api/v1/horoscope', async (req, reply) => {
    const parsed = horoscopeQuerySchema.safeParse(req.query);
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
    const date =
      params.date ?? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });

    const allSigns = await db.getAllZodiacSigns();
    const signs = params.sign ? [params.sign] : allSigns.map((s) => s.sign);
    if (!isSupportedLunarYear(Number(date.slice(0, 4)))) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_YEAR',
          message: `日期年份需在 1900–2100 之间`,
          requestId: req.id,
        },
      });
    }
    const bySign = new Map((await db.getHoroscopesByDate(date)).map((h) => [h.sign, h] as const));
    const data = signs
      .map((sign) => {
        const meta = allSigns.find((s) => s.sign === sign);
        if (!meta) return null;
        // 未采集的日期按需现算（与采集器同一个生成器），避免整页 404。
        const h = bySign.get(sign) ?? generateHoroscope(date, sign);
        return {
          date: h.date,
          sign: h.sign,
          nameZh: meta.nameZh,
          dateFrom: meta.dateFrom,
          dateTo: meta.dateTo,
          element: meta.element,
          scores: {
            overall: h.overall,
            love: h.love,
            career: h.career,
            wealth: h.wealth,
            health: h.health,
          },
          text: {
            overall: h.overallText,
            love: h.loveText,
            career: h.careerText,
            wealth: h.wealthText,
            health: h.healthText,
          },
          luckyColor: h.luckyColor,
          luckyNumber: h.luckyNumber,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const response = {
      data,
      meta: { source: 'computed', generatedAt: new Date().toISOString() },
    };
    const etag = computeEtag(response);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return response;
  });
}
