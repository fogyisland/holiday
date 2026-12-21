/**
 * 人事排班引擎：把「人员名单 + 排班条件」变成一张月度排班表。
 *
 * ## 它解决的问题
 *
 * 排班是典型的**带约束的资源分配**：每天每个班次要几个人，谁哪天不能上、
 * 每周固定休几天、最多连上几天、每月最多上多少天——都要同时满足，
 * 而且要在"尽量公平"的前提下满足。
 *
 * ## 算法
 *
 * 1. **贪心 + 打分**：按天、按班次依次填人，每个候选人按一个打分函数排序，
 *    取分最高的。公平性用"已排天数最少优先"做主键，其余约束做惩罚项。
 * 2. **局部修复**：贪心留下的缺口，用**交换/挪动**迭代修补——
 *    把某人某天的班换给另一个更闲的人，往往能同时消掉一个缺口和一个违规。
 *
 * ## 为什么要打补丁而不是一步到位
 *
 * 完整的排班是 NP-hard 的（本质是带约束的图着色/指派问题），
 * 精确求解需要 SAT/ILP 求解器。这里用"确定性贪心 + 有界局部搜索"：
 * 结果**可复现**（同样输入必得同样输出）、**可解释**（能说出为什么这么排），
 * 且对真实排班规模（几十人、一个月）足够好用。排不满的地方会明确报出缺口，
 * 而不是悄悄少排人。
 */

import type {
  DayRequirement,
  ScheduleAssignment,
  ScheduleConstraints,
  ScheduleInput,
  ScheduleResult,
  ScheduleShortage,
  ScheduleViolation,
  ShiftDef,
  StaffMember,
  StaffSummary,
} from './types.js';

export type {
  DayRequirement,
  ScheduleAssignment,
  ScheduleConstraints,
  ScheduleInput,
  ScheduleResult,
  ScheduleShortage,
  ScheduleViolation,
  ShiftDef,
  StaffMember,
  StaffSummary,
};

/** 某月的全部日期。 */
export function datesOfMonth(month: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: string[] = [];
  for (let d = 1; d <= days; d++) {
    out.push(`${month}-${String(d).padStart(2, '0')}`);
  }
  return out;
}

/** 星期几（0 = 周日）。 */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** 该日期所在周的周一（ISO 周）。 */
const weekKeyCache = new Map<string, string>();
function weekKeyOf(date: string): string {
  const cached = weekKeyCache.get(date);
  if (cached) return cached;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const utc = new Date(Date.UTC(y, m - 1, d));
  const offset = (utc.getUTCDay() + 6) % 7; // 周一=0
  utc.setUTCDate(utc.getUTCDate() - offset);
  const key = utc.toISOString().slice(0, 10);
  if (weekKeyCache.size > 5000) weekKeyCache.clear();
  weekKeyCache.set(date, key);
  return key;
}

interface StaffState {
  member: StaffMember;
  /** 已排班的日期集合。 */
  workDates: Set<string>;
  /** 班次 id → 日期。 */
  byShift: Map<string, Set<string>>;
  /** 日期 → 该天已排的班次。 */
  shiftsByDate: Map<string, Set<string>>;
  /** 每个自然周已上的天数。 */
  workByWeek: Map<string, Set<string>>;
}

export function generateSchedule(input: ScheduleInput): ScheduleResult {
  const constraints = input.constraints ?? {};
  const holidays = new Set(constraints.holidays ?? []);
  const makeupWorkdays = new Set(constraints.makeupWorkdays ?? []);
  const allowHolidayWork = constraints.allowHolidayWork ?? false;

  const days = datesOfMonth(input.month);
  const shifts = input.shifts;

  // 需求表：日期 → 班次 → 人数
  const needs = new Map<string, Map<string, number>>();
  for (const day of days) {
    const map = new Map<string, number>();
    for (const shift of shifts) map.set(shift.id, 1);
    needs.set(day, map);
  }
  for (const requirement of input.requirements ?? []) {
    const map = needs.get(requirement.date) ?? new Map<string, number>();
    for (const [shiftId, count] of Object.entries(requirement.needs)) {
      map.set(shiftId, count);
    }
    needs.set(requirement.date, map);
  }

  // 是否上班日：调休补班日视为上班日；法定假日默认不上班（除非允许加班），其余都上班。
  const isWorkingDay = (date: string): boolean => {
    if (makeupWorkdays.has(date)) return true;
    if (holidays.has(date)) return allowHolidayWork;
    return true;
  };

  const states: StaffState[] = input.staff.map((member) => ({
    member,
    workDates: new Set(),
    byShift: new Map(),
    shiftsByDate: new Map(),
    workByWeek: new Map(),
  }));

  const assignments: ScheduleAssignment[] = [];

  const canWork = (state: StaffState, date: string, shiftId: string): boolean => {
    const member = state.member;
    if (!isWorkingDay(date)) return false;
    if (member.unavailableDates?.includes(date)) return false;
    if (member.weeklyRestDays?.includes(weekdayOf(date))) return false;
    if (member.availableShifts && !member.availableShifts.includes(shiftId)) return false;
    // 一天最多上几个班（默认 1 个）。不限制的话，同一个人会被排进同一天的
    // 早班和晚班，"人手不足"也就永远检测不出来。
    const maxShiftsPerDay = constraints.maxShiftsPerDay ?? 1;
    const shiftsThatDay = state.shiftsByDate.get(date) ?? new Set<string>();
    if (shiftsThatDay.size >= maxShiftsPerDay) return false;
    if (member.maxWorkDaysPerMonth && state.workDates.size >= member.maxWorkDaysPerMonth) {
      return false;
    }
    if (wouldBreakConsecutive(state, date)) return false;
    return true;
  };

  const wouldBreakConsecutive = (state: StaffState, date: string): boolean => {
    const max = state.member.maxConsecutiveDays;
    if (!max) return false;
    // 从 date 往前数连续上班的天数。
    let streak = 0;
    for (let i = 1; i <= max + 1; i++) {
      const prev = shiftDays(date, -i);
      if (!state.workDates.has(prev)) break;
      streak += 1;
    }
    return streak >= max;
  };

  /** 打分：越小越优先。 */
  const score = (state: StaffState, date: string, shiftId: string): number => {
    let value = state.workDates.size * 10;

    // 连排惩罚：违反最大连续天数时重罚（虽然已被 canWork 过滤，这里兜底）。
    if (wouldBreakConsecutive(state, date)) value += 1000;

    // 周休惩罚：这一周已经排满 7 天而要求每周至少休 N 天。
    const minRest = state.member.minRestDaysPerWeek;
    if (minRest) {
      const week = state.workByWeek.get(weekKeyOf(date)) ?? new Set<string>();
      const weekDays = 7 - minRest;
      if (week.size >= weekDays) value += 500;
    }

    // 连排加分：昨天上了同一个班，排今天更省心。
    if (constraints.preferConsecutive) {
      const prev = shiftDays(date, -1);
      if (state.byShift.get(shiftId)?.has(prev)) value -= 4;
    }

    // 稳定排序：同分时按 id，保证结果可复现。
    value += hashTieBreak(state.member.id);
    return value;
  };

  // ---- 贪心填充 ----
  for (const date of days) {
    const demand = needs.get(date);
    if (!demand) continue;
    for (const shift of shifts) {
      let remaining = demand.get(shift.id) ?? 0;
      while (remaining > 0) {
        const candidates = states
          .filter((state) => canWork(state, date, shift.id))
          .sort((a, b) => score(a, date, shift.id) - score(b, date, shift.id));
        const chosen = candidates[0];
        if (!chosen) break;
        assign(chosen, date, shift.id);
        remaining -= 1;
      }
      demand.set(shift.id, remaining);
    }
  }

  // ---- 局部修复：把"闲人"挪到缺口上 ----
  repair(states, needs, assignments, days, shifts, isWorkingDay);

  // ---- 汇总 ----
  const shortages: ScheduleShortage[] = [];
  for (const date of days) {
    const demand = needs.get(date);
    if (!demand) continue;
    for (const shift of shifts) {
      const missing = demand.get(shift.id) ?? 0;
      if (missing > 0) shortages.push({ date, shiftId: shift.id, missing });
    }
  }

  const violations = collectViolations(
    states,
    assignments,
    days,
    holidays,
    makeupWorkdays,
    allowHolidayWork,
  );

  const summary: StaffSummary[] = states.map((state) => {
    const byShift: Record<string, number> = {};
    for (const shift of shifts) {
      byShift[shift.id] = state.byShift.get(shift.id)?.size ?? 0;
    }
    const weekendWorkDays = Array.from(state.workDates).filter((d) => {
      const wd = weekdayOf(d);
      return wd === 0 || wd === 6;
    }).length;
    const holidayWorkDays = Array.from(state.workDates).filter((d) => holidays.has(d)).length;
    const workingDays = days.filter((d) => isWorkingDay(d)).length;
    return {
      staffId: state.member.id,
      name: state.member.name,
      role: state.member.role ?? null,
      workDays: state.workDates.size,
      restDays: workingDays - state.workDates.size,
      byShift,
      weekendWorkDays,
      holidayWorkDays,
    };
  });

  const warnings: string[] = [];
  if (shortages.length > 0) {
    warnings.push(
      `有 ${shortages.length} 处班次人手不足（共缺 ${shortages.reduce((sum, s) => sum + s.missing, 0)} 人），` +
        '可增加人手、放宽每周休息或连续上班限制后重试。',
    );
  }
  if (violations.length > 0) {
    warnings.push(`存在 ${violations.length} 处约束冲突，已在下方列出。`);
  }
  const idle = summary.filter((s) => s.workDays === 0);
  if (idle.length > 0) {
    warnings.push(`${idle.map((s) => s.name).join('、')} 本月未被排班。`);
  }

  return { assignments, summary, shortages, violations, warnings };

  function assign(state: StaffState, date: string, shiftId: string): void {
    state.workDates.add(date);
    const set = state.byShift.get(shiftId) ?? new Set<string>();
    set.add(date);
    state.byShift.set(shiftId, set);
    const dayShifts = state.shiftsByDate.get(date) ?? new Set<string>();
    dayShifts.add(shiftId);
    state.shiftsByDate.set(date, dayShifts);
    const week = state.workByWeek.get(weekKeyOf(date)) ?? new Set<string>();
    week.add(date);
    state.workByWeek.set(weekKeyOf(date), week);
    assignments.push({ date, shiftId, staffId: state.member.id });
  }
}

/**
 * 局部修复：缺口与"过于集中的人"之间做交换。
 *
 * 做法：对每个缺口，找一个当天已排班但**次日没有排班**的人，把他挪到缺口，
 * 再把缺口当天另一个班的某人换过来——一步同时消掉缺口与连排违规。
 * 迭代次数有上限，避免病态输入下死循环。
 */
function repair(
  states: StaffState[],
  needs: Map<string, Map<string, number>>,
  assignments: ScheduleAssignment[],
  days: string[],
  shifts: ShiftDef[],
  isWorkingDay: (date: string) => boolean,
): void {
  const maxPasses = 40;
  for (let pass = 0; pass < maxPasses; pass++) {
    let fixedSomething = false;

    for (const date of days) {
      const demand = needs.get(date);
      if (!demand) continue;
      for (const shift of shifts) {
        while ((demand.get(shift.id) ?? 0) > 0) {
          const moved = tryFillGap(states, needs, assignments, date, shift.id, shifts, isWorkingDay);
          if (!moved) break;
          fixedSomething = true;
        }
      }
    }

    if (!fixedSomething) break;
  }
}

/** 尝试通过"挪班"填掉一个缺口。成功返回 true。 */
function tryFillGap(
  states: StaffState[],
  needs: Map<string, Map<string, number>>,
  assignments: ScheduleAssignment[],
  date: string,
  shiftId: string,
  shifts: ShiftDef[],
  isWorkingDay: (date: string) => boolean,
): boolean {
  const nextDay = shiftDays(date, 1);
  const prevDay = shiftDays(date, -1);

  for (const state of states) {
    const member = state.member;
    if (!isWorkingDay(date)) continue;
    if (member.unavailableDates?.includes(date)) continue;
    if (member.weeklyRestDays?.includes(weekdayOf(date))) continue;
    if (member.availableShifts && !member.availableShifts.includes(shiftId)) continue;
    if (member.maxWorkDaysPerMonth && state.workDates.size >= member.maxWorkDaysPerMonth) {
      continue;
    }
    // 已经在别的班上了，不重复排。
    if (state.workDates.has(date)) continue;

    // 找一个"昨天/前天上过这个班、但今天没上"的人，把他的班挪到今天。
    for (const other of shifts) {
      const otherShiftDates = state.byShift.get(other.id);
      if (!otherShiftDates) continue;
      for (const movedDate of otherShiftDates) {
        if (movedDate !== prevDay && movedDate !== nextDay) continue;
        // 挪走后这个人当天就没有班了，需要另有人补上原来那个班。
        const otherDemand = needs.get(movedDate);
        if (!otherDemand) continue;
        if ((otherDemand.get(other.id) ?? 0) <= 0) continue;

        // 找一个当天能上 other 班的人补上。
        const replacement = states.find(
          (candidate) =>
            candidate !== state &&
            !candidate.workDates.has(movedDate) &&
            (!candidate.member.availableShifts ||
              candidate.member.availableShifts.includes(other.id)) &&
            !(candidate.member.weeklyRestDays ?? []).includes(weekdayOf(movedDate)) &&
            !(candidate.member.unavailableDates ?? []).includes(movedDate),
        );
        if (!replacement) continue;

        // 执行交换。
        removeAssignment(assignments, state, movedDate, other.id);
        state.byShift.get(other.id)?.delete(movedDate);
        state.workDates.delete(movedDate);
        state.workByWeek.get(weekKeyOf(movedDate))?.delete(movedDate);

        removeAssignment(assignments, replacement, movedDate, other.id);
        pushAssignment(assignments, replacement, movedDate, other.id);
        replacement.workDates.add(movedDate);
        const week = replacement.workByWeek.get(weekKeyOf(movedDate)) ?? new Set<string>();
        week.add(movedDate);
        replacement.workByWeek.set(weekKeyOf(movedDate), week);
        const set = replacement.byShift.get(other.id) ?? new Set<string>();
        set.add(movedDate);
        replacement.byShift.set(other.id, set);
        otherDemand.set(other.id, (otherDemand.get(other.id) ?? 0) - 1);

        // 这个人到缺口那天。
        pushAssignment(assignments, state, date, shiftId);
        state.workDates.add(date);
        const shiftSet = state.byShift.get(shiftId) ?? new Set<string>();
        shiftSet.add(date);
        state.byShift.set(shiftId, shiftSet);
        const stateWeek = state.workByWeek.get(weekKeyOf(date)) ?? new Set<string>();
        stateWeek.add(date);
        state.workByWeek.set(weekKeyOf(date), stateWeek);

        const demand = needs.get(date);
        if (demand) demand.set(shiftId, (demand.get(shiftId) ?? 0) - 1);
        return true;
      }
    }
  }
  return false;
}

function removeAssignment(
  assignments: ScheduleAssignment[],
  state: StaffState,
  date: string,
  shiftId: string,
): void {
  const index = assignments.findIndex(
    (a) => a.date === date && a.shiftId === shiftId && a.staffId === state.member.id,
  );
  if (index >= 0) assignments.splice(index, 1);
}

function pushAssignment(
  assignments: ScheduleAssignment[],
  state: StaffState,
  date: string,
  shiftId: string,
): void {
  assignments.push({ date, shiftId, staffId: state.member.id });
}

/** 汇总所有被违反的约束。 */
function collectViolations(
  states: StaffState[],
  assignments: ScheduleAssignment[],
  days: string[],
  holidays: Set<string>,
  makeupWorkdays: Set<string>,
  allowHolidayWork: boolean,
): ScheduleViolation[] {
  const violations: ScheduleViolation[] = [];

  for (const state of states) {
    const member = state.member;
    const sorted = Array.from(state.workDates).sort();

    for (const date of sorted) {
      if (member.unavailableDates?.includes(date)) {
        violations.push({ staffId: member.id, date, reason: '该日标记为不可上班' });
      }
      if (member.weeklyRestDays?.includes(weekdayOf(date))) {
        violations.push({ staffId: member.id, date, reason: '该日为固定周休日' });
      }
      if (!allowHolidayWork && holidays.has(date) && !makeupWorkdays.has(date)) {
        violations.push({ staffId: member.id, date, reason: '法定假日不应排班' });
      }
    }

    // 连续上班天数
    if (member.maxConsecutiveDays) {
      let streak = 1;
      for (let i = 1; i < sorted.length; i++) {
        if (shiftDays(sorted[i - 1]!, 1) === sorted[i]) {
          streak += 1;
          if (streak > member.maxConsecutiveDays) {
            violations.push({
              staffId: member.id,
              date: sorted[i]!,
              reason: `连续上班超过 ${member.maxConsecutiveDays} 天`,
            });
          }
        } else {
          streak = 1;
        }
      }
    }

    // 每月上班天数上限
    if (member.maxWorkDaysPerMonth && sorted.length > member.maxWorkDaysPerMonth) {
      violations.push({
        staffId: member.id,
        date: sorted[sorted.length - 1]!,
        reason: `本月上班 ${sorted.length} 天，超过上限 ${member.maxWorkDaysPerMonth} 天`,
      });
    }

    // 每周至少休息 N 天
    if (member.minRestDaysPerWeek) {
      const byWeek = new Map<string, number>();
      for (const date of sorted) {
        const key = weekKeyOf(date);
        byWeek.set(key, (byWeek.get(key) ?? 0) + 1);
      }
      for (const [week, count] of byWeek) {
        if (count > 7 - member.minRestDaysPerWeek) {
          violations.push({
            staffId: member.id,
            date: week,
            reason: `该周仅休息 ${7 - count} 天，少于要求的 ${member.minRestDaysPerWeek} 天`,
          });
        }
      }
    }
  }

  void assignments;
  void days;
  return violations;
}

/** 日期加减天数。 */
const shiftCache = new Map<string, string>();
function shiftDays(date: string, days: number): string {
  const cacheKey = `${date}|${days}`;
  const cached = shiftCache.get(cacheKey);
  if (cached) return cached;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  const result = shifted.toISOString().slice(0, 10);
  if (shiftCache.size > 5000) shiftCache.clear();
  shiftCache.set(cacheKey, result);
  return result;
}

/** 稳定的平局决胜值（0–1），保证同样输入得到同样结果。 */
function hashTieBreak(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}
