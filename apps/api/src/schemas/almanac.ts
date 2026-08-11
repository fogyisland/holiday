import { z } from 'zod';
import { isoDate } from './common.js';

export const almanacSchema = z.object({
  date: isoDate,
  lunar: z.object({
    year: z.string().nullable(),
    month: z.number().nullable(),
    day: z.number().nullable(),
    monthZh: z.string().nullable(),
    dayZh: z.string().nullable(),
  }),
  ganzhi: z.object({
    year: z.string().nullable(),
    month: z.string().nullable(),
    day: z.string().nullable(),
  }),
  yi: z.array(z.string()),
  ji: z.array(z.string()),
  chong: z.string().nullable(),
  xingxiu: z.string().nullable(),
  jishen: z.array(z.string()),
  xiongshen: z.array(z.string()),
  caiShen: z.string().nullable(),
  xiShen: z.string().nullable(),
  fuShen: z.string().nullable(),
  pengzu: z.union([z.object({ gan: z.string(), zhi: z.string() }), z.object({}).strict()]),
  source: z.enum(['computed', 'manual']),
});

export const almanacQuerySchema = z
  .object({
    date: isoDate.optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .refine(
    (v) => {
      const hasDate = !!v.date;
      const hasFrom = !!v.from;
      const hasTo = !!v.to;
      const hasRange = hasFrom && hasTo;
      if (hasFrom !== hasTo) return false;
      if (hasDate && (hasFrom || hasTo)) return false;
      return hasDate || hasRange;
    },
    { message: '需要 date 或 from+to (二选一)' }
  );