import type { FastifyInstance } from 'fastify';
import { computeEtag } from '../lib/etag.js';
import { getDb } from '../lib/db.js';

export default async function holidaysRoutes(
  app: FastifyInstance,
  opts: { dbPath: string }
): Promise<void> {
  const db = getDb(opts.dbPath);

  app.get<{ Params: { id: string } }>(
    '/api/v1/holidays/meta/:id',
    async (req, reply) => {
      const meta = db.getHolidaysMeta(req.params.id);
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
        meta: {
          source: 'computed' as const,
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
        'public, s-maxage=604800, stale-while-revalidate=2592000'
      );
      return response;
    }
  );
}