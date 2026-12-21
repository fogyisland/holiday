import { z } from 'zod';
import { isoDate } from './common.js';

/**
 * 排课请求的硬上限。
 *
 * 这些不是「顺手加的校验」，而是**CPU 预算**：
 * 排课算法要把「课时」展开成「课节」，再给每一节在所有可用槽位里找位置，
 * 复杂度约等于 `课时数 × 槽位数`。而 `weeklyHours` 过去是
 * `z.record(z.string(), ...)` —— **键数没有任何限制**。
 *
 * 于是：body 里塞 5 万个科目键、`classes` 塞 60 个班 →
 * `60 × 50000 × 20 = 6000 万`节课，每节还要扫 6400 个槽位。
 * 单个未认证请求就能把 CPU 打满几分钟。
 *
 * 真实场景用不到这些数：一个班 20 门课以内、一个学期 120 天以内、
 * 30 个班、100 位老师。所以这些上限**不会影响正常用法**。
 */
const MAX_WEEKLY_HOURS_KEYS = 20;
const MAX_CLASSES = 30;
const MAX_TEACHERS = 100;
const MAX_PERIODS_PER_DAY = 12;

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
  periodsPerDay: z.number().int().min(1).max(MAX_PERIODS_PER_DAY).optional(),
  classes: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(40),
        grade: z.number().int().min(1).max(12),
        weeklyHours: z
          .record(z.string(), z.number().int().min(0).max(20))
          .refine(
            (obj) => Object.keys(obj).length <= MAX_WEEKLY_HOURS_KEYS,
            `每班的周课时科目最多 ${MAX_WEEKLY_HOURS_KEYS} 项`,
          ),
      }),
    )
    .min(1, '至少需要一个班')
    .max(MAX_CLASSES),
  teachers: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(40),
        subjects: z.array(z.string().trim().max(40)).max(30),
        unavailableDates: z.array(isoDate).max(120).optional(),
      }),
    )
    .max(MAX_TEACHERS)
    .optional(),
  noClassDates: z.array(isoDate).max(120).optional(),
  maxPeriodsPerDay: z.number().int().min(1).max(MAX_PERIODS_PER_DAY).optional(),
  allowConsecutiveSameSubject: z.boolean().optional(),
  maxConsecutiveSameSubject: z.number().int().min(1).max(10).optional(),
});

/** 一个学期最多跨多少天（限制展开出的教学日数量）。 */
export const TIMETABLE_MAX_DAYS = 120;
