import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';
import { scheduleInputSchema } from '../schemas/schedule.js';
import { generateSchedule, datesOfMonth } from '@holiday/shared/scheduling';
import { resolveDaysRange } from '../lib/calendar.js';

export default async function scheduleRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  /**
   * 排班同样是**纯计算**端点，耗时与「人数 × 天数 × 班次」成正比。
   * 所以它有自己的限流档，参数里也有硬上限（见 `schemas/schedule.ts`）。
   */
  app.post(
    '/api/v1/schedule/month',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = scheduleInputSchema.safeParse(req.body);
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

      const monthPrefix = `${input.month}-`;
      const outOfMonth = (input.requirements ?? []).find((r) => !r.date.startsWith(monthPrefix));
      if (outOfMonth) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_RANGE',
            message: `需求日期 ${outOfMonth.date} 不在 ${input.month} 月内`,
            requestId: req.id,
          },
        });
      }

      const result = generateSchedule(input);
      reply.header('Cache-Control', 'no-store');
      return {
        data: result,
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  app.get('/api/v1/schedule/sample', async (req, reply) => {
    const query = req.query as { month?: string };
    const month =
      query.month && /^\d{4}-\d{2}$/.test(query.month)
        ? query.month
        : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }).slice(0, 7);

    const days = datesOfMonth(month);
    const { days: monthDays } = await resolveDaysRange(
      db,
      days[0] ?? `${month}-01`,
      days[days.length - 1] ?? `${month}-31`,
    );
    const holidaySet = new Set(
      monthDays.filter((d) => d.isLegalHoliday).map((d) => d.date),
    );
    const holidays = days.filter((date) => holidaySet.has(date));

    const sample = {
      month,
      staff: [
        {
          id: 's1',
          name: '张敏',
          role: '店长',
          weeklyRestDays: [0],
          maxConsecutiveDays: 6,
          maxWorkDaysPerMonth: 26,
          unavailableDates: [],
        },
        {
          id: 's2',
          name: '李强',
          role: '店员',
          weeklyRestDays: [1],
          maxConsecutiveDays: 5,
          maxWorkDaysPerMonth: 24,
          unavailableDates: [],
        },
        {
          id: 's3',
          name: '王芳',
          role: '店员',
          weeklyRestDays: [2],
          maxConsecutiveDays: 5,
          maxWorkDaysPerMonth: 24,
          unavailableDates: [],
        },
        {
          id: 's4',
          name: '刘洋',
          role: '兼职',
          weeklyRestDays: [0, 6],
          maxWorkDaysPerMonth: 12,
          unavailableDates: [],
        },
      ],
      shifts: [
        { id: 'morning', name: '早班', start: '08:00', end: '14:00' },
        { id: 'evening', name: '晚班', start: '14:00', end: '21:00' },
      ],
      constraints: {
        holidays,
        makeupWorkdays: [],
        allowHolidayWork: false,
        preferConsecutive: true,
      },
    };

    reply.header('Cache-Control', 'no-store');
    return {
      data: sample,
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });
}
