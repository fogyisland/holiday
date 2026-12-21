import type { FastifyInstance } from 'fastify';
import { solarTermQuerySchema } from '../schemas/calendar.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { memo } from '../lib/cache.js';
import { getSolarTermsOfYear } from '@holiday/shared/lunar';

export default async function solarTermRoutes(
  app: FastifyInstance,
  opts: { scope?: string } = {},
): Promise<void> {
  const scope = opts.scope ?? 'solar-terms';

  app.get('/api/v1/solar-terms', async (req, reply) => {
    const parsed = solarTermQuerySchema.safeParse(req.query);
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
    let terms: Array<{ date: string; name: string }>;
    try {
      terms = await memo(scope, `solar-terms:${year}`, 86400, () => getSolarTermsOfYear(year));
    } catch (err) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_YEAR',
          message: err instanceof Error ? err.message : '年份无效',
          requestId: req.id,
        },
      });
    }

    const response = {
      data: terms,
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
