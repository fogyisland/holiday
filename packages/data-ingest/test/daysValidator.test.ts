import { describe, it, expect } from 'vitest';
import { validateDays } from '../src/validators/daysValidator.js';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';

describe('validateDays', () => {
  it('accepts generated days', () => {
    const days = generateDaysForYear(2026);
    const result = validateDays(days);
    expect(result.ok).toBe(true);
  });

  it('rejects duplicate dates', () => {
    const days = generateDaysForYear(2026);
    days.push({ ...days[0]! });
    const result = validateDays(days);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((e) => e.includes('Duplicate'))).toBe(true);
  });

  it('rejects legal day with wrong multiplier', () => {
    const days = generateDaysForYear(2026);
    const idx = days.findIndex((d) => d.dayType === 'legal');
    days[idx] = { ...days[idx]!, payMultiplier: 2 };
    const result = validateDays(days);
    expect(result.ok).toBe(false);
  });
});
