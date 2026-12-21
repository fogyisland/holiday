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

  it('derives pengzu / chong / xiu from the day ganzhi instead of random pools', () => {
    // 2026-10-01 日柱 戊申：彭祖百忌取「戊」「申」两条，冲虎煞南，星宿为 lunar-javascript 的「奎」。
    const a = generateAlmanac('2026-10-01');
    expect(a.ganzhiDay).toBe('戊申');
    expect(a.pengzu.gan).toBe('戊不受田田主不祥');
    expect(a.pengzu.zhi).toBe('申不安床鬼祟入房');
    expect(a.chong).toBe('冲虎煞南');
    expect(a.xingxiu).toBe('奎');
    // 相邻两天的彭祖百忌必须不同（随机抽词池时可能撞上同一条）。
    const next = generateAlmanac('2026-10-02');
    expect(next.ganzhiDay).toBe('己酉');
    expect(next.pengzu.gan).toBe('己不破券二比并亡');
  });
});