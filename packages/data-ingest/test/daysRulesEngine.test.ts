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
    const spring = days.find((d) => d.holidayName === '春节');
    expect(spring).toBeDefined();
    expect(spring?.dayType).toBe('legal');
    // Brief verification: 2026 春节 is lunar 2026/1/1 = 2026-02-17.
    expect(spring?.date).toBe('2026-02-17');
  });

  it('marks 除夕 as legal (lunar year-end)', () => {
    const days = generateDaysForYear(2026);
    const chuxi = days.find((d) => d.holidayName === '除夕');
    expect(chuxi).toBeDefined();
    expect(chuxi?.dayType).toBe('legal');
    // Brief verification: 2026 除夕 is lunar 2025/12/last_day = 2026-02-16.
    expect(chuxi?.date).toBe('2026-02-16');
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
