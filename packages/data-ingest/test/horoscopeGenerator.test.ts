import { describe, it, expect } from 'vitest';
import { generateHoroscope } from '../src/sources/horoscopeGenerator.js';
import { ZODIAC_SIGN_SLUGS } from '@holiday/shared';

describe('generateHoroscope', () => {
  it('returns valid horoscope structure', () => {
    const h = generateHoroscope('2026-08-10', 'aries');
    expect(h.date).toBe('2026-08-10');
    expect(h.sign).toBe('aries');
    expect(h.overall).toBeGreaterThanOrEqual(1);
    expect(h.overall).toBeLessThanOrEqual(5);
    expect(h.love).toBeGreaterThanOrEqual(1);
    expect(h.love).toBeLessThanOrEqual(5);
    expect(h.luckyNumber).toBeGreaterThanOrEqual(1);
    expect(h.luckyNumber).toBeLessThanOrEqual(9);
    expect(h.luckyColor).toBeTruthy();
    expect(h.overallText).toBeTruthy();
    expect(h.source).toBe('computed');
  });

  it('is deterministic for same date + sign', () => {
    const a = generateHoroscope('2026-08-10', 'leo');
    const b = generateHoroscope('2026-08-10', 'leo');
    expect(a).toEqual(b);
  });

  it('varies across signs for same date', () => {
    const scores = ZODIAC_SIGN_SLUGS.map((s) => generateHoroscope('2026-08-10', s).overall);
    const unique = new Set(scores);
    expect(unique.size).toBeGreaterThan(2);
  });

  it('exposes all 12 signs', () => {
    expect(ZODIAC_SIGN_SLUGS).toHaveLength(12);
  });
});
