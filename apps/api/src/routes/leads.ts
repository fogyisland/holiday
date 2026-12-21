import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { DataStore } from '@holiday/db';
import { leadInputSchema } from '../schemas/lead.js';

export default async function leadsRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  app.post(
    '/api/v1/leads',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = leadInputSchema.safeParse(req.body);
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

      if (input.website) {
        reply.header('Cache-Control', 'no-store');
        return reply.status(202).send({
          data: { id: null, received: true },
          meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
        });
      }

      const id = randomUUID();
      try {
        await db.insertLead({
          id,
          createdAt: new Date().toISOString(),
          name: input.name,
          email: input.email,
          company: input.company ?? null,
          phone: input.phone ?? null,
          companySize: input.companySize ?? null,
          plan: input.plan ?? null,
          message: input.message,
          source: 'web',
          status: 'new',
        });
      } catch (err) {
        req.log.error({ err }, 'failed to persist lead');
        return reply.status(500).send({
          error: {
            code: 'PERSIST_FAILED',
            message: '提交失败，请稍后重试或直接联系我们',
            requestId: req.id,
          },
        });
      }

      reply.header('Cache-Control', 'no-store');
      return reply.status(201).send({
        data: { id, received: true },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      });
    },
  );
}
