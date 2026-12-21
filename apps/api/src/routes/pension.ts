import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { pensionInputSchema, pensionStatutoryQuerySchema } from '../schemas/pension.js';
import { computeEtag, isEtagMatch } from '../lib/etag.js';
import { calculatePension, statutoryRetirement } from '@holiday/shared/pension';

export default async function pensionRoutes(
  app: FastifyInstance,
  opts: { db?: DataStore } = {},
): Promise<void> {
  const db = opts.db ?? null;

  app.get('/api/v1/pension/regions', async (_req, reply) => {
    const regions = db ? await db.listPensionBases() : [];
    reply.header('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return {
      data: { count: regions.length, regions },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/pension/statutory', async (req, reply) => {
    const parsed = pensionStatutoryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const { birthYear, birthMonth, gender } = parsed.data;

    const response = {
      data: statutoryRetirement(birthYear, birthMonth, gender),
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

  app.post('/api/v1/pension/calculate', async (req, reply) => {
    const parsed = pensionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const input = parsed.data;

    const retirementTotal = (input.retirementYear ?? 0) * 12 + (input.retirementMonth ?? 0);
    const startTotal = input.startYear * 12 + (input.startMonth - 1);
    if (retirementTotal > 0 && startTotal >= retirementTotal) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_RANGE',
          message: '参加工作时间必须早于退休时间',
          requestId: req.id,
        },
      });
    }

    const result = calculatePension(input);
    reply.header('Cache-Control', 'no-store');
    return {
      data: result,
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });
}
