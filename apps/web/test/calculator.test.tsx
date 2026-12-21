import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import CalculatorPage from '../src/app/calculator/page';
import { PayForm } from '../src/components/calculator/PayForm';
import * as api from '../src/lib/api';
import type { PayResult, DayType } from '@holiday/shared';

describe('PayForm — 结果与输入一致性', () => {
  it('修改输入后把旧结果标为过期，并禁止保存', async () => {
    vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });
    render(<PayForm initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }} />);

    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => expect(screen.queryByText(/13,?793/)).not.toBeNull());
    expect(screen.queryByRole('button', { name: /保存/ })).not.toBeNull();

    // 改薪资：旧金额不能再冒充当前输入的结果。
    fireEvent.change(document.getElementById('baseSalary') as HTMLInputElement, {
      target: { value: '20000' },
    });
    expect(screen.queryByRole('button', { name: /保存/ })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('输入已修改');
  });

  it('取消勾选上班日不会把结果误判为过期', async () => {
    vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });
    render(<PayForm initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }} />);
    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /保存/ })).not.toBeNull());

    fireEvent.click(screen.getByRole('button', { name: '全不选' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: /保存/ })).not.toBeNull();
  });
});

function basePayResult(overrides: Partial<PayResult> = {}): PayResult {
  const breakdown = Array.from({ length: 30 }, (_, i) => {
    const day = String(i + 1).padStart(2, '0');
    const type: DayType = i % 7 === 0 || i % 7 === 6 ? 'rest' : 'work';
    return {
      date: `2026-08-${day}`,
      name: null,
      type,
      multiplier: type === 'rest' ? 2 : 1,
      dailyBase: 459.77,
      pay: type === 'rest' ? 919.54 : 459.77,
    };
  });
  const workDays = breakdown.filter((b) => b.type === 'work').length;
  const restDays = breakdown.filter((b) => b.type === 'rest').length;
  return {
    summary: {
      totalDays: 30,
      legalDays: 0,
      restDays,
      workDays,
      dailyBase: 459.77,
      totalPay: 13793.1,
    },
    breakdown,
    rulesApplied: [
      '用人单位安排加班的，应当支付不低于工资的 300% 的工资报酬（《劳动法》第 44 条）',
      '休息日安排劳动者工作又不能安排补休的，支付不低于工资的 200% 的工资报酬',
      '法定节假日加班，无论是否安排补休，均按 3 倍计算',
      '月计薪天数 = (365 - 104) / 12 = 21.75 天',
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('CalculatorPage (Server Component shell)', () => {
  it('renders the page title and disclaimer link', () => {
    render(<CalculatorPage />);
    expect(screen.getByRole('heading', { level: 1, name: '薪酬计算器' })).toBeTruthy();
    const link = screen.getByRole('link', { name: '免责声明' });
    expect(link.getAttribute('href')).toBe('/about');
  });

  it('passes todayInShanghai() and today+30 as default dates into the form', () => {
    // 默认日期来自服务端外壳 `todayInShanghai()`；输入框 value 与之对应
    render(<CalculatorPage />);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
    const startInput = document.getElementById('startDate') as HTMLInputElement;
    const endInput = document.getElementById('endDate') as HTMLInputElement;
    expect(startInput).toBeTruthy();
    expect(endInput).toBeTruthy();
    expect(startInput.value).toBe(today);
    // endDate = startDate + 30；用 Date.UTC 重新算一次
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const shifted = new Date(Date.UTC(y, m - 1, d + 30)).toISOString().slice(0, 10);
    expect(endInput.value).toBe(shifted);
  });
});

describe('PayForm — radio period selector', () => {
  it('renders three salary-period radios and defaults to 月薪', () => {
    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );
    const monthly = screen.getByLabelText('月薪') as HTMLInputElement;
    const daily = screen.getByLabelText('日薪') as HTMLInputElement;
    const hourly = screen.getByLabelText('小时工资') as HTMLInputElement;
    expect(monthly).toBeTruthy();
    expect(daily).toBeTruthy();
    expect(hourly).toBeTruthy();
    expect(monthly.checked).toBe(true);
    expect(daily.checked).toBe(false);
    expect(hourly.checked).toBe(false);
  });

  it('wraps the period radios in role=radiogroup with aria-label', () => {
    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: '薪资周期' });
    expect(group).toBeTruthy();
    const radios = group.querySelectorAll('input[type="radio"]');
    expect(radios.length).toBe(3);
  });
});

describe('PayForm — submission flow', () => {
  it('submits monthly salary with default range and renders totalPay + 30 breakdown rows', async () => {
    const spy = vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );

    const salaryInput = document.getElementById('baseSalary') as HTMLInputElement;
    fireEvent.change(salaryInput, { target: { value: '10000' } });

    const submit = screen.getByRole('button', { name: '计算' });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(screen.getByText('计算结果')).toBeTruthy();
    });

    // totalPay 显示在汇总卡
    expect(screen.getByText(/13,793\.10/)).toBeTruthy();
    // 明细表 30 行
    const rows = document.querySelectorAll('tbody tr');
    expect(rows.length).toBe(30);
    // fetchPay 被调用一次
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toMatchObject({
      startDate: '2026-08-11',
      endDate: '2026-09-10',
      baseSalary: 10000,
      salaryPeriod: 'monthly',
    });
  });

  it('rejects reversed date range client-side and does not call fetchPay', async () => {
    const spy = vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-09-10', endDate: '2026-08-11' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '计算' }));

    await waitFor(() => {
      expect(screen.getByText('结束日期不能早于开始日期')).toBeTruthy();
    });
    expect(spy).not.toHaveBeenCalled();
    expect(document.querySelector('table')).toBeNull();
  });

  it('rejects non-positive baseSalary client-side and does not call fetchPay', async () => {
    const spy = vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );

    // 0
    fireEvent.change(document.getElementById('baseSalary') as HTMLInputElement, {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText('请输入大于 0 的薪资')).toBeTruthy();
    });

    // 负数
    fireEvent.change(document.getElementById('baseSalary') as HTMLInputElement, {
      target: { value: '-100' },
    });
    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText('请输入大于 0 的薪资')).toBeTruthy();
    });

    // 空
    fireEvent.change(document.getElementById('baseSalary') as HTMLInputElement, {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText('请输入大于 0 的薪资')).toBeTruthy();
    });

    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects baseSalary above MAX_BASE_SALARY (10,000,000) client-side', async () => {
    const spy = vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );

    // 科学计数法 + 直接大数都应被拒
    fireEvent.change(document.getElementById('baseSalary') as HTMLInputElement, {
      target: { value: '1e10' },
    });
    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText(/薪资上限/)).toBeTruthy();
    });

    fireEvent.change(document.getElementById('baseSalary') as HTMLInputElement, {
      target: { value: '99999999' },
    });
    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText(/薪资上限/)).toBeTruthy();
    });

    expect(spy).not.toHaveBeenCalled();
  });

  it('shows loading state when fetchPay never resolves', async () => {
    vi.spyOn(api, 'fetchPay').mockImplementation(
      () => new Promise(() => {
        // never resolves
      }),
    );

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '计算' }));

    await waitFor(() => {
      const btn = screen.getByRole('button', { name: /计算中/ }) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
    });
  });

  it('shows friendly error and clears old result when fetchPay rejects', async () => {
    const spy = vi.spyOn(api, 'fetchPay');
    // 第一次成功（建立旧 result）
    spy.mockResolvedValueOnce({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });
    // 第二次失败
    spy.mockRejectedValueOnce(new Error('API 500 /api/v1/pay/calculate'));

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText('计算结果')).toBeTruthy();
    });
    expect(spy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText('API 500 /api/v1/pay/calculate')).toBeTruthy();
    });
    // 不显示旧 result
    expect(document.querySelector('table')).toBeNull();
  });
});

describe('PayForm — rules list rendering', () => {
  it('renders all four rules when rulesApplied is non-empty', async () => {
    vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '计算' }));

    await waitFor(() => {
      expect(screen.getByText('适用规则')).toBeTruthy();
    });
    expect(screen.getByText(/300%/)).toBeTruthy();
    expect(screen.getByText(/200%/)).toBeTruthy();
    expect(screen.getByText(/3 倍/)).toBeTruthy();
    expect(screen.getByText(/21\.75/)).toBeTruthy();
  });

  it('does not mount RulesList when rulesApplied is empty', async () => {
    vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult({ rulesApplied: [] }),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '计算' }));

    await waitFor(() => {
      expect(screen.getByText('计算结果')).toBeTruthy();
    });
    expect(screen.queryByText('适用规则')).toBeNull();
  });
});

describe('PayForm — breakdown table uses semantic <table>', () => {
  it('renders <table>, <thead>, <tbody> with 6 columns', async () => {
    vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '计算' }));

    await waitFor(() => {
      expect(document.querySelector('table')).toBeTruthy();
    });
    expect(document.querySelector('thead')).toBeTruthy();
    expect(document.querySelector('tbody')).toBeTruthy();
    // 表头 6 列
    const ths = document.querySelectorAll('thead th');
    expect(ths.length).toBe(6);
    // 30 行 × 6 td
    const tds = document.querySelectorAll('tbody tr:first-child td');
    expect(tds.length).toBe(6);
  });
});

describe('PayForm — no navigation on submit', () => {
  it('does not trigger route changes when the submit button is clicked', async () => {
    const spy = vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: basePayResult(),
      meta: { source: 'computed', generatedAt: '2026-08-11T00:00:00.000Z' },
    });

    // 监视 history.replaceState，确保 submit 不会触发路由变化
    const replaceSpy = vi.spyOn(window.history, 'replaceState');

    render(
      <PayForm
        initial={{ startDate: '2026-08-11', endDate: '2026-09-10' }}
      />,
    );

    const btn = screen.getByRole('button', { name: '计算' }) as HTMLButtonElement;
    expect(btn.type).toBe('button');
    fireEvent.click(btn);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
    });
    // 没有 form 提交、没有 router.replace
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
  });
});

describe('PayForm — date checklist', () => {
  it('lists dates in range checked by default and excludes unchecked dates from totalPay', async () => {
    vi.spyOn(api, 'fetchPay').mockResolvedValue({
      data: {
        summary: {
          totalDays: 2,
          legalDays: 1,
          restDays: 0,
          workDays: 1,
          dailyBase: 500,
          totalPay: 2000,
        },
        breakdown: [
          { date: '2026-10-01', name: '国庆节', type: 'legal', multiplier: 3, dailyBase: 500, pay: 1500 },
          { date: '2026-10-02', name: null, type: 'work', multiplier: 1, dailyBase: 500, pay: 500 },
        ],
        rulesApplied: [],
      },
      meta: { source: 'computed', generatedAt: '2026-10-01T00:00:00.000Z' },
    });

    render(<PayForm initial={{ startDate: '2026-10-01', endDate: '2026-10-02' }} />);

    const checkboxes = document.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    expect(checkboxes.length).toBe(2);
    expect(checkboxes[0]?.checked).toBe(true);
    expect(checkboxes[1]?.checked).toBe(true);

    // 取消勾选第二天
    fireEvent.click(checkboxes[1]!);
    expect(checkboxes[1]?.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: '计算' }));
    await waitFor(() => {
      expect(screen.getByText('计算结果')).toBeTruthy();
    });
    expect(document.querySelectorAll('tbody tr').length).toBe(1);
    expect(screen.getAllByText(/1,500\.00/).length).toBe(2);
  });
});
