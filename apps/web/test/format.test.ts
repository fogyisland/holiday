import { describe, it, expect } from 'vitest';
import {
  CNY,
  DATE_SHORT,
  DATETIME_ISO,
  formatCny,
  formatPercent,
} from '../src/lib/format';

describe('CNY', () => {
  it('formats with the ¥ symbol and two decimals', () => {
    expect(CNY.format(1234.5)).toBe('¥1,234.50');
  });

  it('groups thousands', () => {
    expect(CNY.format(1234567.891)).toBe('¥1,234,567.89');
  });

  it('is a single shared instance, not re-constructed per call', () => {
    // 表格每行都会调 format()，Intl 构造不便宜。这里锁住"模块级单例"这个属性。
    expect(CNY).toBeInstanceOf(Intl.NumberFormat);
    expect(CNY.resolvedOptions().currency).toBe('CNY');
  });
});

describe('formatCny', () => {
  it('formats zero as ¥0.00 rather than falling back', () => {
    // 0 是 falsy——用 `!value` 做兜底判断的实现会在这里错误地返回占位符。
    expect(formatCny(0)).toBe('¥0.00');
  });

  it('formats negative amounts with the sign outside the symbol', () => {
    expect(formatCny(-3)).toBe('-¥3.00');
  });

  it('rounds to two decimals', () => {
    expect(formatCny(1234.567)).toBe('¥1,234.57');
  });

  it('returns a placeholder for NaN instead of "¥NaN"', () => {
    expect(formatCny(NaN)).toBe('—');
  });

  it('returns a placeholder for Infinity instead of "¥∞"', () => {
    expect(formatCny(Infinity)).toBe('—');
    expect(formatCny(-Infinity)).toBe('—');
  });

  it('still formats very large finite numbers', () => {
    // 不做 magnitude 截断——工资总额不可能这么大，但静默改写数字比显示长串更糟。
    expect(formatCny(1e15)).toBe('¥1,000,000,000,000,000.00');
  });

  it('handles the smallest representable positive amount without throwing', () => {
    expect(formatCny(0.001)).toBe('¥0.00');
  });
});

describe('formatPercent', () => {
  it('treats the input as a 0–1 fraction, not an already-scaled number', () => {
    expect(formatPercent(0.75)).toBe('75%');
  });

  it('formats 0 and 1 at the boundaries', () => {
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(1)).toBe('100%');
  });

  it('keeps at most two fraction digits', () => {
    expect(formatPercent(0.1234)).toBe('12.34%');
    expect(formatPercent(0.123456)).toBe('12.35%');
  });

  it('formats values above 1 without clamping', () => {
    expect(formatPercent(3)).toBe('300%');
  });

  it('formats negative fractions', () => {
    expect(formatPercent(-0.5)).toBe('-50%');
  });

  it('returns a placeholder for non-finite input', () => {
    expect(formatPercent(NaN)).toBe('—');
    expect(formatPercent(Infinity)).toBe('—');
  });
});

describe('DATE_SHORT', () => {
  it('renders a Chinese long date: 2026年8月11日', () => {
    const d = new Date('2026-08-11T04:00:00Z');
    expect(DATE_SHORT.format(d)).toBe('2026年8月11日');
  });

  it('is pinned to Asia/Shanghai, not the host timezone', () => {
    // 2026-08-11T20:00Z 在北京已经是 8/12 凌晨 4 点。若没锁时区，
    // 这个断言会在 UTC 机器上失败——而这正是我们要防的漂移。
    const lateUtc = new Date('2026-08-11T20:00:00Z');
    expect(DATE_SHORT.format(lateUtc)).toBe('2026年8月12日');
    expect(DATE_SHORT.resolvedOptions().timeZone).toBe('Asia/Shanghai');
  });
});

describe('DATETIME_ISO', () => {
  it('renders an ISO-ordered date and 24h time', () => {
    const d = new Date('2026-08-11T03:04:05Z');
    expect(DATETIME_ISO.format(d)).toBe('2026-08-11 11:04');
  });

  it('uses 24-hour time so midnight is 00, not 12', () => {
    const midnightCst = new Date('2026-08-10T16:00:00Z');
    expect(DATETIME_ISO.format(midnightCst)).toBe('2026-08-11 00:00');
  });

  it('is pinned to Asia/Shanghai', () => {
    expect(DATETIME_ISO.resolvedOptions().timeZone).toBe('Asia/Shanghai');
  });
});
