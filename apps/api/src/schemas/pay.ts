import { z } from 'zod';
import { isoDate } from './common.js';

export const payInputSchema = z.object({
  startDate: isoDate,
  endDate: isoDate,
  baseSalary: z.number().positive(),
  salaryPeriod: z.enum(['monthly', 'daily', 'hourly']),
});

export const payResultSchema = z.object({
  data: z.object({
    summary: z.object({
      totalDays: z.number().int(),
      legalDays: z.number().int(),
      restDays: z.number().int(),
      workDays: z.number().int(),
      dailyBase: z.number(),
      totalPay: z.number(),
    }),
    breakdown: z.array(z.object({
      date: isoDate,
      name: z.string().nullable(),
      type: z.enum(['work', 'rest', 'legal']),
      multiplier: z.number(),
      dailyBase: z.number(),
      pay: z.number(),
    })),
    rulesApplied: z.array(z.string()),
  }),
  meta: z.object({
    source: z.literal('computed'),
    generatedAt: z.string(),
  }),
});