import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { payInputSchema } from '../schemas/pay.js';
import { calculatePay, dateRange } from '@holiday/shared';
import { resolveDaysRange } from '../lib/calendar.js';
import { isSupportedLunarYear } from '@holiday/shared/lunar';

export default async function payRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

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
        error: { code: 'INVALID_RANGE', message: 'end < start', requestId: req.id },
      });
    }

    const daySpan = Math.round(
      (Date.parse(`${input.endDate}T00:00:00Z`) - Date.parse(`${input.startDate}T00:00:00Z`)) / 86_400_000,
    );
    if (!Number.isFinite(daySpan) || daySpan + 1 > 366) {
      return reply.status(400).send({
        error: { code: 'INVALID_RANGE', message: '范围必须在 1-366 天', requestId: req.id },
      });
    }
    const startYear = Number(input.startDate.slice(0, 4));
    const endYear = Number(input.endDate.slice(0, 4));
    if (!isSupportedLunarYear(startYear) || !isSupportedLunarYear(endYear)) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_YEAR',
          message: `年份需在 1900–2100 之间，收到 ${startYear}–${endYear}`,
          requestId: req.id,
        },
      });
    }
    dateRange(input.startDate, input.endDate);

    const { days } = await resolveDaysRange(db, input.startDate, input.endDate);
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
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });
}
