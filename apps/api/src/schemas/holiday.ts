import { z } from 'zod';

export const holidaysMetaSchema = z.object({
  id: z.string(),
  nameZh: z.string(),
  nameEn: z.string().nullable(),
  description: z.string().nullable(),
  origin: z.string().nullable(),
  customs: z.array(z.string()),
  taboos: z.array(z.string()),
  food: z.string().nullable(),
  greeting: z.string().nullable(),
});