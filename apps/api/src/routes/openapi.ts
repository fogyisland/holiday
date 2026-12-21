import type { FastifyInstance } from 'fastify';
import { buildOpenApiDocument } from '../lib/openapi.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';

/**
 * OpenAPI 描述文档端点。
 *
 * `GET /api/v1/openapi.json` — 机器可读的 API 描述。
 *
 * 站点上的 `/api-docs` 页面消费这个 JSON，页面上写的和机器读到的是同一份，
 * 不会出现「文档说有、接口没有」。
 */
export default async function openapiRoutes(
  app: FastifyInstance,
  opts: { apiKeysConfigured: boolean; serverUrl: string }
): Promise<void> {
  app.get('/api/v1/openapi.json', async (req, reply) => {
    const document = buildOpenApiDocument({
      apiKeysConfigured: opts.apiKeysConfigured,
      serverUrl: opts.serverUrl,
    });
    const etag = computeEtag(document);
    if (isEtagMatch(req.headers['if-none-match'], etag)) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Content-Type', 'application/json; charset=utf-8');
    reply.header('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return document;
  });
}
