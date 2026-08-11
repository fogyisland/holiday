import { z } from 'zod';

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');

export const envelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    data,
    meta: z.object({
      source: z.enum(['official', 'computed', 'manual']),
      generatedAt: z.string(),
    }),
  });

export const errorResponse = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
  }),
});