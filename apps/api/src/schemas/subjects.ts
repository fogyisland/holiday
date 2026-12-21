import { z } from 'zod';
import { isoDate } from './common.js';

/** 一次考试的分数与位次。 */
const examEntrySchema = z.object({
  score: z.number().min(0).max(1500).nullable().optional(),
  rank: z.number().int().min(1).max(2_000_000).nullable().optional(),
});

/** 一门科目的输入。 */
const subjectInputSchema = z.object({
  subjectId: z.enum(['physics', 'chemistry', 'biology', 'politics', 'history', 'geography']),
  exams: z.array(examEntrySchema).max(12).default([]),
  /** 该科**全校**选考人数（校内位次换算百分位的分母）。 */
  candidateCount: z.number().int().min(1).max(2_000_000).nullable().optional(),
});

/** 选科推荐请求体。 */
export const subjectSelectionSchema = z.object({
  mode: z.enum(['3+3', '3+1+2']),
  /** 3+1+2 模式下的首选科目。 */
  firstChoice: z.enum(['physics', 'history']).optional(),
  subjects: z.array(subjectInputSchema).max(6).default([]),
  /** 位次取最好的一次、最近一次，还是各次百分位取平均。 */
  rankStrategy: z.enum(['best', 'latest', 'average']).optional(),
  /** 未填 candidateCount 时的兜底人数（该校该科选考人数）。 */
  defaultCandidateCount: z.number().int().min(1).max(2_000_000).optional(),
  /** 出生信息：用于「八卦选科」（文化娱乐参考）。 */
  bazi: z
    .object({
      date: isoDate,
      hour: z.number().int().min(0).max(23).nullable().optional(),
    })
    .nullable()
    .optional(),
  /** 用户的目标专业大类 id；给了就以目标专业覆盖率排序。 */
  targetGroups: z.array(z.string().max(40)).max(20).optional(),
});

/** 八字查询请求体。query 参数是字符串，必须 coerce。 */
export const baziQuerySchema = z.object({
  date: isoDate,
  hour: z.coerce.number().int().min(0).max(23).nullable().optional(),
});
