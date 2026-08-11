import { describe, it, expect } from 'vitest';
import { generateAlmanac } from '../src/sources/almanacGenerator.js';

describe('generateAlmanac', () => {
  it('returns valid almanac structure', () => {
    const a = generateAlmanac('2026-08-10');
    expect(a.date).toBe('2026-08-10');
    expect(a.lunarYear).toMatch(/^[一-龥]{2}$/);
    expect(a.lunarMonth).toBeGreaterThan(0);
    expect(a.lunarDay).toBeGreaterThan(0);
    expect(Array.isArray(a.yi)).toBe(true);
    expect(Array.isArray(a.ji)).toBe(true);
    expect(a.yi.length).toBeGreaterThan(0);
    expect(a.ji.length).toBeGreaterThan(0);
    expect(a.ganzhiDay).toMatch(/^[一-龥]{2}$/);
    expect(a.source).toBe('computed');
  });

  it('reproduces same output for fixed date (deterministic)', () => {
    const a1 = generateAlmanac('2026-08-10');
    const a2 = generateAlmanac('2026-08-10');
    expect(a1).toEqual(a2);
  });

  it('yi and ji do not overlap', () => {
    const a = generateAlmanac('2026-08-10');
    const overlap = a.yi.filter((y) => a.ji.includes(y));
    expect(overlap).toHaveLength(0);
  });
});