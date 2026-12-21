import { describe, it, expect } from 'vitest';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';

describe('generateDaysForYear', () => {
  it('returns 365 or 366 days', () => {
    const days = generateDaysForYear(2026);
    expect(days.length).toBe(365);
    const leap = generateDaysForYear(2028);
    expect(leap.length).toBe(366);
  });

  it('marks 元旦 as legal', () => {
    const days = generateDaysForYear(2026);
    const newYear = days.find((d) => d.date === '2026-01-01');
    expect(newYear?.dayType).toBe('legal');
    expect(newYear?.holidayName).toBe('元旦');
    expect(newYear?.payMultiplier).toBe(3);
  });

  it('marks 春节 as legal (lunar-derived)', () => {
    const days = generateDaysForYear(2026);
    // 2024 修订版下除夕（02-16）也属于春节法定假日，
    // 因此不能取「第一个」条目，要按正月初一的确定日期取。
    const spring = days.find((d) => d.date === '2026-02-17');
    expect(spring).toBeDefined();
    expect(spring?.dayType).toBe('legal');
    expect(spring?.holidayName).toBe('春节');
    // Brief verification: 2026 春节 is lunar 2026/1/1 = 2026-02-17.
    expect(spring?.date).toBe('2026-02-17');
  });

  it('marks 春节法定四天（除夕至初三，2024 修订版）', () => {
    const days = generateDaysForYear(2026);
    const spring = days.filter((d) => d.holidayName === '春节');
    expect(spring.map((d) => d.date)).toEqual(['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19']);
    expect(spring.every((d) => d.payMultiplier === 3)).toBe(true);
  });

  it('marks 除夕 as a statutory holiday from 2025 (2024 修订版)', () => {
    // 自 2025-01-01 起除夕纳入法定节假日（国务院令第 795 号），
    // 之前旧口径把除夕当休息日算 2 倍，会少付加班费。
    const days = generateDaysForYear(2026);
    const chuxi = days.find((d) => d.date === '2026-02-16');
    expect(chuxi?.dayType).toBe('legal');
    expect(chuxi?.holidayName).toBe('春节');
    expect(chuxi?.payMultiplier).toBe(3);
  });

  it('marks 5 月 2 日为劳动节法定节假日（2025 年起）', () => {
    const days = generateDaysForYear(2026);
    expect(days.find((d) => d.date === '2026-05-02')?.isLegalHoliday).toBe(true);
    expect(days.find((d) => d.date === '2026-05-02')?.payMultiplier).toBe(3);
  });

  it('2024 年及以前仍按旧口径（除夕与 5 月 2 日不是法定假日）', () => {
    const days = generateDaysForYear(2024);
    expect(days.find((d) => d.date === '2024-02-09')?.isLegalHoliday).toBe(false);
    expect(days.find((d) => d.date === '2024-05-02')?.isLegalHoliday).toBe(false);
    expect(days.filter((d) => d.isLegalHoliday)).toHaveLength(11);
  });

  it('handles leap year 2028 with 366 days', () => {
    const days = generateDaysForYear(2028);
    expect(days.length).toBe(366);
  });

  it('marks weekends as rest', () => {
    const days = generateDaysForYear(2026);
    // 2026-01-24 is a Saturday outside any holiday window.
    // (Brief's original 2026-10-03 is in 国庆节, which is a legal holiday, not rest.)
    const sat = days.find((d) => d.date === '2026-01-24');
    expect(sat?.dayType).toBe('rest');
  });

  it('assigns source as computed', () => {
    const days = generateDaysForYear(2026);
    expect(days.every((d) => d.source === 'computed')).toBe(true);
  });
});
