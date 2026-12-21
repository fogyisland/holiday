import { z } from 'zod';
import { isoDate } from './common.js';

/**
 * 万年历相关端点的查询参数。
 *
 * 年份范围对齐 `lunar-javascript` 的有效区间（1900–2100）：
 * 超出范围的年份没有可信的农历/节气数据，与其返回一个看起来正常的
 * 错误结果，不如直接拒绝。
 */
export const LUNAR_MIN_YEAR = 1900;
export const LUNAR_MAX_YEAR = 2100;

export const calendarQuerySchema = z.object({
  year: z.coerce.number().int().min(LUNAR_MIN_YEAR).max(LUNAR_MAX_YEAR).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

export const calendarDayQuerySchema = z.object({
  date: isoDate,
});

export const solarTermQuerySchema = z.object({
  year: z.coerce.number().int().min(LUNAR_MIN_YEAR).max(LUNAR_MAX_YEAR),
});

export const lunarQuerySchema = z.object({
  date: isoDate.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const exportQuerySchema = z.object({
  from: isoDate,
  to: isoDate,
});

/** 请求体的分页/批量上限，防止一次拉爆内存。 */
export const MAX_RANGE_DAYS = 366;
