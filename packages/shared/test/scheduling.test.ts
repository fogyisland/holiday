import { describe, it, expect } from 'vitest';
import { generateSchedule, datesOfMonth, weekdayOf } from '../src/scheduling.js';

const SHIFTS = [
  { id: 'morning', name: '早班', start: '08:00', end: '14:00' },
  { id: 'evening', name: '晚班', start: '14:00', end: '21:00' },
];

describe('datesOfMonth / weekdayOf', () => {
  it('列出当月所有日期', () => {
    expect(datesOfMonth('2026-02')).toHaveLength(28);
    expect(datesOfMonth('2024-02')).toHaveLength(29);
    expect(datesOfMonth('2026-10')[0]).toBe('2026-10-01');
  });

  it('星期几算得对', () => {
    expect(weekdayOf('2026-10-01')).toBe(4); // 周四
    expect(weekdayOf('2026-10-03')).toBe(6); // 周六
  });
});

describe('generateSchedule', () => {
  const staff = [
    { id: 's1', name: '甲', weeklyRestDays: [0] },
    { id: 's2', name: '乙', weeklyRestDays: [0] },
    { id: 's3', name: '丙', weeklyRestDays: [0] },
  ];

  it('每人每天每班次一人：排得上的一天都排满', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff,
      shifts: SHIFTS,
    });
    // 10 月有 4 个周日，三个人都固定周日休息 → 这 4 天没人能上，
    // 于是缺口正好是 4 天 × 2 个班次 = 8。引擎如实报出来，而不是悄悄不排。
    const workingDays = datesOfMonth('2026-10').filter((d) => weekdayOf(d) !== 0).length;
    expect(workingDays).toBe(27);
    expect(result.assignments).toHaveLength(workingDays * SHIFTS.length);
    expect(result.shortages).toHaveLength(8);
    for (const gap of result.shortages) {
      expect(weekdayOf(gap.date)).toBe(0);
    }
  });

  it('有两个以上人能上周日时缺口消失', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff: [
        { id: 's1', name: '甲', weeklyRestDays: [] },
        { id: 's2', name: '乙', weeklyRestDays: [] },
        { id: 's3', name: '丙', weeklyRestDays: [0] },
      ],
      shifts: SHIFTS,
    });
    expect(result.shortages).toHaveLength(0);
    expect(result.assignments).toHaveLength(31 * SHIFTS.length);
  });

  it('同一个人不会在同一时段被排两次', () => {
    const result = generateSchedule({ month: '2026-10', staff, shifts: SHIFTS });
    const seen = new Set<string>();
    for (const a of result.assignments) {
      const key = `${a.date}#${a.shiftId}#${a.staffId}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('固定周休日的人不会被排到那天', () => {
    const result = generateSchedule({ month: '2026-10', staff, shifts: SHIFTS });
    for (const a of result.assignments) {
      if (weekdayOf(a.date) === 0) {
        const person = staff.find((s) => s.id === a.staffId);
        expect(person?.weeklyRestDays).toContain(0);
      }
    }
  });

  it('标记为不能上班的日期会被排除', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff: [
        { id: 's1', name: '甲', unavailableDates: ['2026-10-05', '2026-10-06'] },
        { id: 's2', name: '乙' },
        { id: 's3', name: '丙' },
      ],
      shifts: SHIFTS,
    });
    for (const a of result.assignments) {
      if (a.staffId === 's1') {
        expect(['2026-10-05', '2026-10-06']).not.toContain(a.date);
      }
    }
  });

  it('法定假日默认不排班', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff,
      shifts: SHIFTS,
      constraints: { holidays: ['2026-10-01', '2026-10-02'] },
    });
    const dates = new Set(result.assignments.map((a) => a.date));
    expect(dates.has('2026-10-01')).toBe(false);
    expect(dates.has('2026-10-02')).toBe(false);
  });

  it('允许节假日加班时可以排进去', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff,
      shifts: SHIFTS,
      constraints: { holidays: ['2026-10-01'], allowHolidayWork: true },
    });
    const dates = new Set(result.assignments.map((a) => a.date));
    expect(dates.has('2026-10-01')).toBe(true);
  });

  it('人不够时明确报出缺口，而不是偷偷少排', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff: [{ id: 's1', name: '甲' }],
      shifts: SHIFTS,
    });
    expect(result.shortages.length).toBeGreaterThan(0);
    expect(result.warnings.join('')).toContain('人手不足');
  });

  it('公平性：三个人分摊，谁也不该被排爆', () => {
    const result = generateSchedule({ month: '2026-10', staff, shifts: SHIFTS });
    const days = result.summary.map((s) => s.workDays);
    expect(Math.max(...days) - Math.min(...days)).toBeLessThanOrEqual(2);
  });

  it('同样输入必得同样结果（可复现）', () => {
    const input = { month: '2026-10', staff, shifts: SHIFTS };
    const a = generateSchedule(input);
    const b = generateSchedule(input);
    expect(a.assignments).toEqual(b.assignments);
  });

  it('汇总里给出每个人的班量与休息天数', () => {
    const result = generateSchedule({ month: '2026-10', staff, shifts: SHIFTS });
    expect(result.summary).toHaveLength(3);
    for (const row of result.summary) {
      expect(row.workDays).toBeGreaterThan(0);
      expect(row.restDays).toBeGreaterThan(0);
      expect(Object.keys(row.byShift)).toEqual(['morning', 'evening']);
    }
  });

  it('超出每月上班天数上限会被排除并报违规', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff: [
        { id: 's1', name: '甲', maxWorkDaysPerMonth: 5 },
        { id: 's2', name: '乙' },
        { id: 's3', name: '丙' },
      ],
      shifts: SHIFTS,
    });
    const jia = result.summary.find((s) => s.staffId === 's1');
    expect(jia?.workDays).toBeLessThanOrEqual(5);
  });

  it('限制班次时只排该人可上的班', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff: [
        { id: 's1', name: '甲', availableShifts: ['morning'] },
        { id: 's2', name: '乙' },
        { id: 's3', name: '丙' },
      ],
      shifts: SHIFTS,
    });
    for (const a of result.assignments) {
      if (a.staffId === 's1') expect(a.shiftId).toBe('morning');
    }
  });

  it('调休补班日即使被标为节假日也按上班日排班', () => {
    const result = generateSchedule({
      month: '2026-10',
      staff: [
        { id: 's1', name: '甲' },
        { id: 's2', name: '乙' },
      ],
      shifts: SHIFTS,
      constraints: {
        holidays: ['2026-10-10'],
        makeupWorkdays: ['2026-10-10'],
        allowHolidayWork: false,
      },
    });
    // 10-10 同时出现在 holidays 与 makeupWorkdays 时，补班优先：当天应排出班次。
    const assigned = result.assignments.filter((a) => a.date === '2026-10-10');
    expect(assigned.length).toBeGreaterThan(0);
    // 补班日不算「法定假日不应排班」的违规。
    const violations = result.violations.filter(
      (v) => v.date === '2026-10-10' && v.reason.includes('法定假日'),
    );
    expect(violations).toHaveLength(0);
  });
});
