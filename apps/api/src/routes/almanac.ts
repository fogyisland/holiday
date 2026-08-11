import type { FastifyInstance } from 'fastify';
import { almanacQuerySchema } from '../schemas/almanac.js';
import { computeEtag } from '../lib/etag.js';
import { getDb } from '../lib/db.js';
import { dateRange } from '@holiday/shared';

export default async function almanacRoutes(
  app: FastifyInstance,
  opts: { dbPath: string }
): Promise<void> {
  const db = getDb(opts.dbPath);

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

    const dates = dateRange(start, end);
    if (dates.length === 0 || dates.length > 366) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_RANGE',
          message: '范围必须在 1-366 天',
          requestId: req.id,
        },
      });
    }

    const items = dates
      .map((d) => db.getAlmanac(d))
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const response = {
      data: items,
      meta: {
        source: 'computed',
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
      'public, s-maxage=86400, stale-while-revalidate=604800'
    );
    return response;
  });
}