import { describe, it, expect } from 'vitest';
import {
  calculatePension,
  minimumContributionYears,
  retirementMonths,
  statutoryRetirement,
  accountBalance,
  RETIREMENT_MONTHS,
} from '../src/pension.js';

/**
 * 延迟退休的法定退休年龄。
 *
 * 期望值取自人社部发布的《男职工延迟法定退休年龄对照表》与
 * 《原法定退休年龄 55/50 周岁的女职工延迟法定退休年龄对照表》：
 * 男职工 1965 年 1–4 月出生 → 60 周岁 1 个月；1965 年 5–8 月 → 60 周岁 2 个月；
 * 1968 年 9–12 月 → 61 周岁；1976 年 9 月起 → 63 周岁。
 */
describe('statutoryRetirement', () => {
  it('男职工：1965 年 1 月出生 → 60 周岁 1 个月', () => {
    const r = statutoryRetirement(1965, 1, 'male');
    expect(r.delayMonths).toBe(1);
    expect(r.retirementAgeMonths).toBe(60 * 12 + 1);
    expect(r.retirementAge).toBeCloseTo(60 + 1 / 12, 6);
  });

  it('男职工：1965 年 5 月出生 → 60 周岁 2 个月', () => {
    expect(statutoryRetirement(1965, 5, 'male').delayMonths).toBe(2);
  });

  it('男职工：1968 年 9 月出生 → 61 周岁', () => {
    const r = statutoryRetirement(1968, 9, 'male');
    expect(r.delayMonths).toBe(12);
    expect(r.retirementAgeMonths).toBe(61 * 12);
  });

  it('男职工：1976 年 9 月起出生 → 63 周岁（延迟封顶 36 个月）', () => {
    const r = statutoryRetirement(1976, 9, 'male');
    expect(r.delayMonths).toBe(36);
    expect(r.retirementAgeMonths).toBe(63 * 12);
  });

  it('原 55 周岁女职工：1970 年 1 月出生 → 55 周岁 1 个月', () => {
    const r = statutoryRetirement(1970, 1, 'female55');
    expect(r.delayMonths).toBe(1);
    expect(r.retirementAgeMonths).toBe(55 * 12 + 1);
  });

  it('原 55 周岁女职工：1981 年 9 月起出生 → 58 周岁', () => {
    const r = statutoryRetirement(1981, 9, 'female55');
    expect(r.delayMonths).toBe(36);
    expect(r.retirementAgeMonths).toBe(58 * 12);
  });

  it('原 50 周岁女职工：1975 年 1 月出生 → 50 周岁 1 个月', () => {
    const r = statutoryRetirement(1975, 1, 'female50');
    expect(r.delayMonths).toBe(1);
    expect(r.retirementAgeMonths).toBe(50 * 12 + 1);
  });

  it('原 50 周岁女职工：1984 年 11 月起出生 → 55 周岁', () => {
    const r = statutoryRetirement(1984, 11, 'female50');
    expect(r.delayMonths).toBe(60);
    expect(r.retirementAgeMonths).toBe(55 * 12);
  });

  it('政策实施前出生（1965 年 1 月前）不受延迟影响', () => {
    expect(statutoryRetirement(1960, 6, 'male').delayMonths).toBe(0);
    expect(statutoryRetirement(1960, 6, 'male').retirementAgeMonths).toBe(60 * 12);
  });

  it('退休年月由出生年月与退休年龄推出', () => {
    const r = statutoryRetirement(1980, 6, 'male');
    expect(r.retirementYear).toBe(2043);
    expect(r.retirementMonth).toBe(6);
  });
});

describe('minimumContributionYears', () => {
  it('2030 年前是 15 年', () => {
    expect(minimumContributionYears(2026)).toBe(15);
    expect(minimumContributionYears(2029)).toBe(15);
  });

  it('2030 年起每年提高 6 个月', () => {
    expect(minimumContributionYears(2030)).toBe(15.5);
    expect(minimumContributionYears(2031)).toBe(16);
    expect(minimumContributionYears(2038)).toBe(19.5);
  });

  it('2039 年起是 20 年', () => {
    expect(minimumContributionYears(2039)).toBe(20);
    expect(minimumContributionYears(2045)).toBe(20);
  });
});

describe('retirementMonths（计发月数表）', () => {
  it('取自国发〔2005〕38 号附表', () => {
    expect(retirementMonths(60 * 12)).toBe(139);
    expect(retirementMonths(50 * 12)).toBe(195);
    expect(retirementMonths(55 * 12)).toBe(170);
    expect(retirementMonths(63 * 12)).toBe(117);
    expect(retirementMonths(46 * 12)).toBe(212);
    expect(retirementMonths(47 * 12)).toBe(207);
    expect(retirementMonths(48 * 12)).toBe(204);
    expect(retirementMonths(49 * 12)).toBe(199);
    expect(retirementMonths(68 * 12)).toBe(75);
    expect(retirementMonths(69 * 12)).toBe(65);
    expect(retirementMonths(40 * 12)).toBe(233);
    expect(retirementMonths(70 * 12)).toBe(56);
  });

  it('进一法：50 周岁 1 个月按 51 周岁取', () => {
    expect(retirementMonths(50 * 12 + 1)).toBe(RETIREMENT_MONTHS[51]);
    expect(retirementMonths(50 * 12 + 1)).toBe(190);
  });

  it('低于 40 周岁按 233 个月、高于 70 周岁按 56 个月', () => {
    expect(retirementMonths(35 * 12)).toBe(233);
    expect(retirementMonths(75 * 12)).toBe(56);
  });
});

describe('accountBalance', () => {
  it('每年计入缴费基数的 8%，按年复利', () => {
    const balance = accountBalance(1000, 10, 0);
    expect(balance).toBeCloseTo(1000 * 0.08 * 12 * 10, 2);
  });

  it('利率为正时按标准年金终值复利公式计算', () => {
    const balance = accountBalance(8000, 30, 3);
    const annual = 8000 * 0.08 * 12;
    const expected = annual * ((Math.pow(1.03, 30) - 1) / 0.03) * 1.015;
    expect(balance).toBeCloseTo(expected, 2);
    expect(balance).toBeGreaterThan(accountBalance(8000, 30, 0));
  });
});

describe('calculatePension', () => {
  const baseInput = {
    gender: 'male' as const,
    birthYear: 1965,
    birthMonth: 1,
    startYear: 1985,
    startMonth: 1,
    retirementYear: 2025,
    retirementMonth: 6,
    contributionBase: 5000,
    wageBase: 5000,
    contributionIndex: 1,
    accountRate: 3,
  };

  it('按统一办法拆出三部分并给出合计', () => {
    const result = calculatePension(baseInput);

    // 缴费年限 40 年 5 个月（结果保留两位小数）
    expect(result.contributionYears).toBeCloseTo(40.42, 2);
    // 61 周岁退休 → 计发月数 132
    expect(result.retirementMonths).toBe(132);

    // 基础养老金 = 5000 × (1+1) ÷ 2 × 40.4167 × 1%
    expect(result.basePension).toBeCloseTo(5000 * 40.4167 * 0.01, 1);

    // 个人账户养老金 = 个人账户余额 ÷ 132
    expect(result.accountPension).toBeCloseTo(result.accountBalance / 132, 1);

    expect(result.totalMonthly).toBeCloseTo(
      result.basePension + result.accountPension + result.transitionalPension,
      1,
    );
    expect(result.totalAnnual).toBeCloseTo(result.totalMonthly * 12, 0);
  });

  it('替代率 = 月养老金 ÷ 缴费基数', () => {
    const result = calculatePension(baseInput);
    expect(result.replacementRate).toBeCloseTo(result.totalMonthly / 5000, 4);
  });

  it('缴费年限不足最低要求时给出提示', () => {
    const result = calculatePension({ ...baseInput, startYear: 2015 });
    expect(result.meetsMinimum).toBe(false);
    expect(result.minContributionYears).toBe(15);
  });

  it('有视同缴费年限时叠加过渡性养老金', () => {
    const withDeemed = calculatePension({
      ...baseInput,
      deemedYears: 10,
      indexedWage: 5000,
    });
    const without = calculatePension(baseInput);
    // 过渡性养老金 = (5000 + 5000) ÷ 2 × 10 × 1% = 500
    expect(withDeemed.transitionalPension).toBeCloseTo(500, 1);
    expect(withDeemed.totalMonthly).toBeCloseTo(
      without.totalMonthly + 500,
      1,
    );
  });

  it('未传 indexedWage 时按 wageBase × contributionIndex 计算过渡性养老金', () => {
    const r = calculatePension({
      ...baseInput,
      contributionBase: 4000,
      wageBase: 8000,
      contributionIndex: 1.5,
      deemedYears: 10,
    });
    // indexedWage = 8000 × 1.5 = 12000; 过渡性 = (8000 + 12000) / 2 × 10 × 1% = 1000
    expect(r.transitionalPension).toBeCloseTo(1000, 1);
  });

  it('不给退休年月时按法定退休年月计算', () => {
    const auto = calculatePension({
      ...baseInput,
      retirementYear: undefined,
      retirementMonth: undefined,
    });
    expect(auto.retirementYear).toBe(auto.statutory.retirementYear);
    expect(auto.retirementMonth).toBe(auto.statutory.retirementMonth);
  });

  it('缴费指数越高，基础养老金越高', () => {
    const low = calculatePension({ ...baseInput, contributionIndex: 0.6 });
    const high = calculatePension({ ...baseInput, contributionIndex: 2 });
    expect(high.basePension).toBeGreaterThan(low.basePension);
  });

  it('结果里带计算依据', () => {
    const result = calculatePension(baseInput);
    expect(result.rules.length).toBeGreaterThanOrEqual(3);
    expect(result.rules.join('')).toContain('国发〔2005〕38 号');
  });
});
