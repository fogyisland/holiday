import type { FastifyInstance } from 'fastify';
import { horoscopeQuerySchema } from '../schemas/horoscope.js';
import { computeEtag } from '../lib/etag.js';
import { getDb } from '../lib/db.js';

export default async function horoscopeRoutes(
  app: FastifyInstance,
  opts: { dbPath: string }
): Promise<void> {
  const db = getDb(opts.dbPath);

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
      params.date ??
      new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });

    const allSigns = db.getAllZodiacSigns();
    const signs = params.sign ? [params.sign] : allSigns.map((s) => s.sign);
    const data = signs
      .map((sign) => {
        const h = db.getHoroscope(date, sign);
        const meta = allSigns.find((s) => s.sign === sign);
        if (!h || !meta) return null;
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
    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header(
      'Cache-Control',
      'public, s-maxage=3600, stale-while-revalidate=86400'
    );
    return response;
  });
}
