import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import { ShiftScheduler } from '../src/components/schedule/ShiftScheduler';

/**
 * 排班页的**换月刷新**（P0-3 回归防线）。
 *
 * ## 这个缺陷为什么严重
 *
 * 排班算法靠 `constraints.holidays` 避让法定假日
 * （`allowHolidayWork: false`）。过去组件只在挂载时拉一次示例名单，
 * **不带月份**，于是用户改了月份以后：
 *
 * - 新月份真正的法定假日被排上了人；
 * - 上个月的法定假日反被当成休息日浪费掉；
 * - 界面上照旧显示「本月法定假日 N 天已自动排除」，**毫无提示**。
 *
 * 这是全站唯一会**静默产出错误业务结果**的缺陷。
 */
interface SampleResponse {
  month: string;
  staff: Array<{
    id: string;
    name: string;
    role: string;
    weeklyRestDays: number[];
    maxConsecutiveDays: number;
  }>;
  shifts: Array<{ id: string; name: string; start: string; end: string }>;
  constraints: { holidays: string[] };
}

function sampleFor(month: string, holidays: string[]): SampleResponse {
  return {
    month,
    staff: [
      {
        id: 's1',
        name: '张敏',
        role: '店长',
        weeklyRestDays: [0],
        maxConsecutiveDays: 6,
      },
    ],
    shifts: [{ id: 'morning', name: '早班', start: '08:00', end: '14:00' }],
    constraints: { holidays },
  };
}

/** 找到「本月法定假日 …」那一行（只看它，避免祖先元素重复匹配）。 */
function holidayLine(container: HTMLElement): string {
  const found = Array.from(container.querySelectorAll('p')).find((p) =>
    p.textContent?.includes('本月法定假日'),
  );
  return found?.textContent ?? '';
}

describe('ShiftScheduler 换月刷新法定假日', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('切换月份后重新拉取该月假日并更新展示', async () => {
    const requested: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        requested.push(url);
        const month = url.includes('month=')
          ? new URL(url, 'http://x').searchParams.get('month')!
          : '2026-10';
        const holidays = month === '2026-10' ? ['2026-10-01', '2026-10-02'] : ['2026-11-05'];
        // 只实现组件用到的那两个方法，不依赖 jsdom 里的 Response 构造器
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: sampleFor(month, holidays) }),
        } as unknown as Response;
      }),
    );

    const { container } = render(<ShiftScheduler />);

    // 首次加载：默认月份（2026-10），此时请求不带 month 参数
    await waitFor(() => {
      expect(holidayLine(container)).toContain('2026-10-01');
    });
    expect(requested.some((u) => u.includes('/api/v1/schedule/sample'))).toBe(true);

    // 换月份
    const monthInput = container.querySelector('input[type="month"]') as HTMLInputElement;
    expect(monthInput).toBeTruthy();
    fireEvent.change(monthInput, { target: { value: '2026-11' } });

    // 必须重新拉取 11 月的假日，展示的假日也要换成 11 月的
    await waitFor(() => {
      expect(requested.some((u) => u.includes('month=2026-11'))).toBe(true);
    });
    await waitFor(() => {
      expect(holidayLine(container)).toContain('2026-11-05');
    });
    expect(holidayLine(container)).not.toContain('2026-10-01');
  });
});
