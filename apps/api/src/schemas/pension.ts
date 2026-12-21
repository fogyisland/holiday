import { z } from 'zod';

/**
 * 退休金计算的请求体。
 *
 * 上下界的取值参考各地实际口径：
 * - 计发基数与缴费基数：几百到几万元，取 100–100000 元/月；
 * - 平均缴费工资指数：政策允许 0.6–3；
 * - 记账利率：0–10%；
 * - 缴费年限：1–60 年（超过 40 年的极少，但不做硬性禁止）。
 */
export const pensionInputSchema = z.object({
  gender: z.enum(['male', 'female50', 'female55']),
  birthYear: z.number().int().min(1940).max(2010),
  birthMonth: z.number().int().min(1).max(12),
  startYear: z.number().int().min(1950).max(2100),
  startMonth: z.number().int().min(1).max(12),
  retirementYear: z.number().int().min(1990).max(2100).optional(),
  retirementMonth: z.number().int().min(1).max(12).optional(),
  contributionBase: z.number().min(100).max(100_000),
  wageBase: z.number().min(100).max(100_000),
  contributionIndex: z.number().min(0.6).max(3),
  accountRate: z.number().min(0).max(10),
  deemedYears: z.number().min(0).max(40).optional(),
  indexedWage: z.number().min(0).max(100_000).optional(),
  transitionCoeff: z.number().min(0.005).max(0.03).optional(),
});

export const pensionStatutoryQuerySchema = z.object({
  birthYear: z.coerce.number().int().min(1940).max(2010),
  birthMonth: z.coerce.number().int().min(1).max(12),
  gender: z.enum(['male', 'female50', 'female55']),
});
