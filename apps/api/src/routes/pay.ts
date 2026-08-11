import type { FastifyInstance } from 'fastify';
import { payInputSchema } from '../schemas/pay.js';
import { calculatePay, dateRange } from '@holiday/shared';
import { getDb } from '../lib/db.js';

export default async function payRoutes(
  app: FastifyInstance,
  opts: { dbPath: string }
): Promise<void> {
  const db = getDb(opts.dbPath);

  app.post('/api/v1/pay/calculate', async (req, reply) => {
    const parsed = payInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const input = parsed.data;

    if (input.endDate < input.startDate) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_RANGE',
          message: 'end < start',
          requestId: req.id,
        },
      });
    }

    const dates = dateRange(input.startDate, input.endDate);
    if (dates.length === 0 || dates.length > 366) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_RANGE',
          message: '范围必须在 1-366 天',
          requestId: req.id,
        },
      });
    }

    const days = db.getDaysRange(input.startDate, input.endDate);
    const dayOverrides: Record<string, 'work' | 'rest' | 'legal'> = {};
    const holidayNames: Record<string, string> = {};
    for (const d of days) {
      dayOverrides[d.date] = d.dayType;
      if (d.holidayName) holidayNames[d.date] = d.holidayName;
    }

    const result = calculatePay({ ...input, dayOverrides, holidayNames });
    reply.header('Cache-Control', 'no-store');
    return {
      data: result,
      meta: {
        source: 'computed' as const,
        generatedAt: new Date().toISOString(),
      },
    };
  });
}