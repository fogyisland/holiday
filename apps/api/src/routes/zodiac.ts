import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { memo } from '../lib/cache.js';

export default async function zodiacRoutes(
  app: FastifyInstance,
  opts: { db: DataStore; scope: string },
): Promise<void> {
  const { db, scope } = opts;

  app.get('/api/v1/zodiac-signs', async (req, reply) => {
    const signs = await memo(scope, 'zodiac-signs', 86400, () => db.getAllZodiacSigns());

    const response = {
      data: signs,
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
