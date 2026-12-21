import { describe, it, expect } from 'vitest';
import { calculateBazi, formatBazi } from '../src/bazi.js';

/**
 * 八字排盘。
 *
 * 断言用的是**可核对的锚点**：
 * - 1949-10-01 是甲子日（广为人知的锚点）；
 * - 2000-01-01 在立春前，年柱仍是 1999 年的己卯；
 * - 2024-02-04 立春当日，年柱由癸卯换成甲辰；
 * - 五虎遁「丙辛必定寻庚起」：丙午年正月（寅月）天干为庚。
 */
describe('calculateBazi', () => {
  it('1949-10-01 日柱为甲子', () => {
    const bazi = calculateBazi('1949-10-01', 10);
    expect(`${bazi.day.stem}${bazi.day.branch}`).toBe('甲子');
    expect(`${bazi.year.stem}${bazi.year.branch}`).toBe('己丑');
  });

  it('年柱以立春为界，不是元旦', () => {
    const before = calculateBazi('2024-02-03', 10);
    const after = calculateBazi('2024-02-04', 10);
    expect(`${before.year.stem}${before.year.branch}`).toBe('癸卯');
    expect(`${after.year.stem}${after.year.branch}`).toBe('甲辰');
  });

  it('元旦到立春之间算上一年', () => {
    const bazi = calculateBazi('2000-01-01', 12);
    expect(`${bazi.year.stem}${bazi.year.branch}`).toBe('己卯');
  });

  it('月柱以节气分界：惊蛰后进卯月', () => {
    const before = calculateBazi('2026-03-04', 10);
    const after = calculateBazi('2026-03-05', 10);
    expect(before.month.branch).toBe('寅');
    expect(after.month.branch).toBe('卯');
  });

  it('月支随节气推进：白露后酉月、立冬后亥月', () => {
    expect(calculateBazi('2026-10-01', 8).month.branch).toBe('酉');
    expect(calculateBazi('2026-11-20', 10).month.branch).toBe('亥');
  });

  it('五虎遁：丙年正月天干为庚', () => {
    // 2026 是丙午年，寅月（立春后）应为庚寅
    const bazi = calculateBazi('2026-02-10', 10);
    expect(`${bazi.month.stem}${bazi.month.branch}`).toBe('庚寅');
  });

  it('五鼠遁：戊日子时为壬子', () => {
    // 2000-01-01 是戊午日，子时（23 时）应为壬子
    const bazi = calculateBazi('2000-01-01', 23);
    expect(`${bazi.hour.stem}${bazi.hour.branch}`).toBe('壬子');
  });

  it('子时从 23 点起算', () => {
    expect(calculateBazi('2000-01-01', 23).hour.branch).toBe('子');
    expect(calculateBazi('2000-01-01', 0).hour.branch).toBe('子');
    expect(calculateBazi('2000-01-01', 1).hour.branch).toBe('丑');
  });

  it('五行计数覆盖八字八个字', () => {
    const bazi = calculateBazi('2026-10-01', 8);
    const total = Object.values(bazi.elementCounts).reduce((a, b) => a + b, 0);
    expect(total).toBe(8);
  });

  it('不给出生时间时按时柱子时计，并说明', () => {
    const bazi = calculateBazi('2026-10-01');
    expect(bazi.birthHour).toBeNull();
    expect(bazi.hour.branch).toBe('子');
    expect(bazi.boundaryNote).toContain('未填出生时间');
  });

  it('formatBazi 排成一行四柱', () => {
    const bazi = calculateBazi('2026-10-01', 8);
    expect(formatBazi(bazi).split(' ')).toHaveLength(4);
    expect(formatBazi(bazi)).toBe('丙午 丁酉 戊申 丙辰');
  });

  it('非法日期抛错', () => {
    expect(() => calculateBazi('不是日期')).toThrow();
  });
});
