import { describe, it, expect } from 'vitest';
import { dateRange, isWeekend } from '../src/date.js';

describe('dateRange', () => {
  it('returns inclusive range', () => {
    expect(dateRange('2026-10-01', '2026-10-03')).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
    ]);
  });

  it('returns empty when end < start', () => {
    expect(dateRange('2026-10-03', '2026-10-01')).toEqual([]);
  });

  it('returns single date when start == end', () => {
    expect(dateRange('2026-10-01', '2026-10-01')).toEqual(['2026-10-01']);
  });
});

describe('isWeekend', () => {
  it('returns true for Saturday', () => {
    expect(isWeekend('2026-10-03')).toBe(true); // 2026-10-03 is Saturday
  });

  it('returns false for Wednesday', () => {
    expect(isWeekend('2026-10-07')).toBe(false);
  });
});
