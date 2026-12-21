import { z } from 'zod';
import { isoDate } from './common.js';

/**
 * 人事排班的请求体。
 *
 * 人员、班次、需求都是"结构化但字段多"的东西，zod 的 schema 写起来长，
 * 但换来的是**参数错误当场报出来**，而不是排班排完才发现某个人没上班。
 */

export const staffMemberSchema = z.object({
  id: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  role: z.string().trim().max(40).optional(),
  unavailableDates: z.array(isoDate).max(120).optional(),
  weeklyRestDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  maxConsecutiveDays: z.number().int().min(1).max(31).optional(),
  minRestDaysPerWeek: z.number().int().min(0).max(7).optional(),
  maxWorkDaysPerMonth: z.number().int().min(0).max(31).optional(),
  availableShifts: z.array(z.string().trim().max(40)).max(20).optional(),
});

export const shiftSchema = z.object({
  id: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  start: z.string().regex(/^\d{2}:\d{2}$/, '时间格式应为 HH:mm'),
  end: z.string().regex(/^\d{2}:\d{2}$/, '时间格式应为 HH:mm'),
});

export const dayRequirementSchema = z.object({
  date: isoDate,
  needs: z.record(z.string(), z.number().int().min(0).max(100)),
});

export const scheduleInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, '月份格式应为 YYYY-MM'),
  staff: z.array(staffMemberSchema).min(1, '至少需要一位员工').max(500),
  shifts: z.array(shiftSchema).min(1, '至少需要一个班次').max(10),
  requirements: z.array(dayRequirementSchema).max(40).optional(),
  constraints: z
    .object({
      holidays: z.array(isoDate).max(40).optional(),
      makeupWorkdays: z.array(isoDate).max(40).optional(),
      allowHolidayWork: z.boolean().optional(),
      preferConsecutive: z.boolean().optional(),
      minWorkDaysPerMonth: z.number().int().min(0).max(31).optional(),
      maxShiftsPerDay: z.number().int().min(1).max(4).optional(),
    })
    .optional(),
});
