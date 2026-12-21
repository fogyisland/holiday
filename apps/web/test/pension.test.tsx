import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PensionResultCard } from '../src/components/pension/PensionResultCard';
import { PensionForm } from '../src/components/pension/PensionForm';
import type { PensionResult } from '@holiday/shared';

function sampleResult(overrides: Partial<PensionResult> = {}): PensionResult {
  return {
    statutory: {
      gender: 'male',
      originalAgeMonths: 720,
      retirementAgeMonths: 756,
      delayMonths: 36,
      retirementYear: 2043,
      retirementMonth: 6,
      retirementAge: 63,
      policyLabel: '男职工：每四个月延迟一个月，逐步延迟至 63 周岁',
    },
    retirementYear: 2043,
    retirementMonth: 6,
    contributionYears: 30,
    retirementMonths: 117,
    accountBalance: 320000,
    basePension: 2600,
    accountPension: 2735,
    transitionalPension: 0,
    totalMonthly: 5335,
    totalAnnual: 64020,
    replacementRate: 0.5335,
    minContributionYears: 20,
    meetsMinimum: true,
    rules: [
      '基础养老金 = 退休时计发基数 × (1 + 平均缴费工资指数) ÷ 2 × 缴费年限 × 1%（国发〔2005〕38 号）',
    ],
    ...overrides,
  };
}

describe('PensionResultCard', () => {
  it('给出月额、年度额与替代率', () => {
    const { container } = render(<PensionResultCard result={sampleResult()} />);
    const text = container.textContent ?? '';
    expect(text).toContain('5,335');
    expect(text).toContain('64,020');
    expect(text).toContain('53.3%');
  });

  it('拆出基础养老金、个人账户养老金与计发月数', () => {
    const { container } = render(<PensionResultCard result={sampleResult()} />);
    const text = container.textContent ?? '';
    expect(text).toContain('基础养老金');
    expect(text).toContain('2,600');
    expect(text).toContain('个人账户养老金');
    expect(text).toContain('2,735');
    expect(text).toContain('117');
  });

  it('显示法定退休年龄与延迟月数', () => {
    const { container } = render(<PensionResultCard result={sampleResult()} />);
    const text = container.textContent ?? '';
    expect(text).toContain('63 周岁');
    expect(text).toContain('延迟 36 个月');
  });

  it('缴费年限不足时给出提示', () => {
    const { container } = render(
      <PensionResultCard result={sampleResult({ meetsMinimum: false })} />,
    );
    expect(container.textContent).toContain('未达最低要求');
  });

  it('达标时给出提示', () => {
    const { container } = render(<PensionResultCard result={sampleResult()} />);
    expect(container.textContent).toContain('已达最低要求');
  });

  it('有过渡性养老金时单独列出', () => {
    const { container } = render(
      <PensionResultCard result={sampleResult({ transitionalPension: 500 })} />,
    );
    expect(container.textContent).toContain('过渡性养老金');
  });

  it('列出计算依据', () => {
    const { container } = render(<PensionResultCard result={sampleResult()} />);
    expect(container.textContent).toContain('计算依据');
    expect(container.textContent).toContain('国发〔2005〕38 号');
  });
});

describe('PensionForm', () => {
  it('渲染全部输入项', () => {
    const { container } = render(<PensionForm />);
    const labels = Array.from(container.querySelectorAll('label')).map((l) =>
      (l.textContent ?? '').trim(),
    );
    expect(labels.some((t) => t.includes('出生年月'))).toBe(true);
    expect(labels.some((t) => t.includes('参加工作年月'))).toBe(true);
    expect(labels.some((t) => t.includes('缴费基数'))).toBe(true);
    expect(labels.some((t) => t.includes('计发基数'))).toBe(true);
    expect(labels.some((t) => t.includes('平均缴费工资指数'))).toBe(true);
    expect(labels.some((t) => t.includes('记账利率'))).toBe(true);
    expect(labels.some((t) => t.includes('视同缴费年限'))).toBe(true);
  });

  it('未出结果时先给出计算口径说明', () => {
    const { container } = render(<PensionForm />);
    const text = container.textContent ?? '';
    expect(text).toContain('基础养老金');
    expect(text).toContain('个人账户养老金');
    expect(text).toContain('测算退休金');
  });
});
