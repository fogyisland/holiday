import { describe, it, expect } from 'vitest';
import { calculatePay } from '../src/pay.js';

describe('calculatePay', () => {
  it('computes 3x pay for national-day legal holidays', () => {
    const result = calculatePay({
      startDate: '2026-10-01',
      endDate: '2026-10-03',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: {
        '2026-10-01': 'legal',
        '2026-10-02': 'legal',
        '2026-10-03': 'legal',
      },
    });
    expect(result.summary.totalDays).toBe(3);
    expect(result.summary.legalDays).toBe(3);
    expect(result.summary.totalPay).toBeCloseTo(9000, 2); // 3 天 × 1000/天 × 3 倍 = 9000
  });

  it('computes 2x pay for rest days', () => {
    const result = calculatePay({
      startDate: '2026-10-04',
      endDate: '2026-10-04',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: { '2026-10-04': 'rest' },
    });
    expect(result.summary.restDays).toBe(1);
    expect(result.summary.totalPay).toBeCloseTo(2000, 2); // 1000 × 2
  });

  it('computes 1x pay for work days', () => {
    const result = calculatePay({
      startDate: '2026-10-08',
      endDate: '2026-10-08',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: { '2026-10-08': 'work' },
    });
    expect(result.summary.workDays).toBe(1);
    expect(result.summary.totalPay).toBeCloseTo(1000, 2);
  });

  it('uses 21.75 as monthly work-day divisor', () => {
    const result = calculatePay({
      startDate: '2026-10-01',
      endDate: '2026-10-01',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: { '2026-10-01': 'legal' },
    });
    expect(result.breakdown[0]?.dailyBase).toBeCloseTo(1000, 2);
  });

  it('handles empty range', () => {
    const result = calculatePay({
      startDate: '2026-10-03',
      endDate: '2026-10-01',
      baseSalary: 10000,
      salaryPeriod: 'monthly',
      dayOverrides: {},
    });
    expect(result.summary.totalDays).toBe(0);
  });
});
