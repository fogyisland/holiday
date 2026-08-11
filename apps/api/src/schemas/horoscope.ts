import { z } from 'zod';
import { isoDate } from './common.js';

export const horoscopeSchema = z.object({
  date: isoDate,
  sign: z.string(),
  nameZh: z.string(),
  dateFrom: z.string(),
  dateTo: z.string(),
  element: z.string(),
  scores: z.object({
    overall: z.number().int().min(1).max(5),
    love: z.number().int().min(1).max(5),
    career: z.number().int().min(1).max(5),
    wealth: z.number().int().min(1).max(5),
    health: z.number().int().min(1).max(5),
  }),
  text: z.object({
    overall: z.string().nullable(),
    love: z.string().nullable(),
    career: z.string().nullable(),
    wealth: z.string().nullable(),
    health: z.string().nullable(),
  }),
  luckyColor: z.string().nullable(),
  luckyNumber: z.number().nullable(),
});

export const horoscopeQuerySchema = z.object({
  date: isoDate.optional(),
  sign: z.string().optional(),
});
