import { z } from 'zod';
import { isoDate } from './common.js';

/** 排课请求体。 */
export const timetableInputSchema = z.object({
  startDate: isoDate,
  endDate: isoDate,
  weekdays: z.array(z.number().int().min(0).max(6)).min(1, '至少选择一天'),
  periods: z
    .array(
      z.object({
        index: z.number().int().min(1).max(20),
        label: z.string().trim().min(1).max(20),
        slot: z.enum(['morning', 'afternoon', 'evening']),
      }),
    )
    .min(1, '至少需要一节课')
    .max(16)
    .optional(),
  /** 只要给节数就够——服务端按「上午 4 节 / 下午 4 节」生成节次。 */
  periodsPerDay: z.number().int().min(1).max(16).optional(),
  classes: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(40),
        grade: z.number().int().min(1).max(12),
        weeklyHours: z.record(z.string(), z.number().int().min(0).max(20)),
      }),
    )
    .min(1, '至少需要一个班')
    .max(60),
  teachers: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(40),
        subjects: z.array(z.string().trim().max(40)).max(30),
        unavailableDates: z.array(isoDate).max(120).optional(),
      }),
    )
    .max(300)
    .optional(),
  noClassDates: z.array(isoDate).max(120).optional(),
  maxPeriodsPerDay: z.number().int().min(1).max(20).optional(),
  allowConsecutiveSameSubject: z.boolean().optional(),
  maxConsecutiveSameSubject: z.number().int().min(1).max(10).optional(),
});
