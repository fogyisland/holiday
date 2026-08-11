import { z } from 'zod';
import { isoDate } from './common.js';

export const dayTypeSchema = z.enum(['work', 'rest', 'legal']);
export const sourceSchema = z.enum(['official', 'computed', 'manual']);

export const daySchema = z.object({
  date: isoDate,
  year: z.number().int(),
  isLegalHoliday: z.boolean(),
  isObservedOff: z.boolean(),
  isMakeupWork: z.boolean(),
  holidayName: z.string().nullable(),
  dayType: dayTypeSchema,
  payMultiplier: z.number(),
  source: sourceSchema,
  sourceUrl: z.string().nullable(),
  notes: z.string().nullable(),
});

export const todayResponseSchema = z.object({
  data: daySchema.extend({
    weekday: z.string(),
    nextHoliday: z
      .object({
        date: isoDate,
        name: z.string(),
        daysUntil: z.number().int(),
      })
      .nullable(),
  }),
  meta: z.object({
    source: sourceSchema,
    generatedAt: z.string(),
  }),
});

export const daysQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});