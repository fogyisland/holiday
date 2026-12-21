import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { LaohuangliMonthStrip } from '../src/components/almanac/LaohuangliMonthStrip';
import { LaohuangliNav } from '../src/components/almanac/LaohuangliNav';
import type { CalendarDay } from '../src/lib/api';

/**
 * `next/navigation` 的 hook 只能在 App Router 的上下文里调用，测试环境没有这个
 * 上下文（会抛 invariant）。这里用最小实现替换掉——翻页条只用到 `replace`。
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function makeDay(overrides: Partial<CalendarDay> = {}): CalendarDay {
  return {
    date: '2026-10-01',
    weekday: 'Thursday',
    weekdayZh: '星期四',
    dayType: 'legal',
    isLegalHoliday: true,
    isObservedOff: false,
    isMakeupWork: false,
    holidayName: '国庆节',
    payMultiplier: 3,
    source: 'computed',
    fromDatabase: false,
    lunar: {
      date: '2026-10-01',
      lunarYear: 2026,
      lunarMonth: 8,
      lunarDay: 21,
      isLeapMonth: false,
      monthZh: '八月',
      dayZh: '廿一',
      shengXiao: '马',
      ganzhiYear: '丙午',
      ganzhiMonth: '丁酉',
      ganzhiDay: '戊申',
      festivals: [],
      otherFestivals: [],
    },
    solarTerm: null,
    festivals: [],
    otherFestivals: [],
    ...overrides,
  };
}

/** 当月日期序列（1 号起）。 */
function daysOfOctober(count: number): CalendarDay[] {
  return Array.from({ length: count }, (_, i) =>
    makeDay({
      date: `2026-10-${String(i + 1).padStart(2, '0')}`,
      holidayName: i === 0 ? '国庆节' : null,
      isLegalHoliday: i === 0,
      dayType: i === 0 ? 'legal' : 'work',
      solarTerm: i === 0 ? '寒露' : null,
    }),
  );
}

describe('LaohuangliMonthStrip（本月日历总表）', () => {
  it('当前日期用 aria-current="date" 标记，其余日期不带', () => {
    // 与万年历日期格同一套语义：选中/当前用 aria-current，不用 aria-pressed。
    const { container } = render(
      <LaohuangliMonthStrip
        year={2026}
        month={10}
        days={daysOfOctober(3)}
        currentDate="2026-10-02"
      />,
    );
    const links = Array.from(container.querySelectorAll('a'));
    expect(links.map((l) => l.getAttribute('aria-current'))).toEqual([null, 'date', null]);
  });

  it('每个日期都链到自己的黄历页', () => {
    const { container } = render(
      <LaohuangliMonthStrip
        year={2026}
        month={10}
        days={daysOfOctober(2)}
        currentDate="2026-10-01"
      />,
    );
    const hrefs = Array.from(container.querySelectorAll('a')).map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual(['/almanac/2026-10-01', '/almanac/2026-10-02']);
  });

  it('月首之前按星期补空格（10 月 1 日是周四 → 前面 4 格）', () => {
    const { container } = render(
      <LaohuangliMonthStrip
        year={2026}
        month={10}
        days={daysOfOctober(1)}
        currentDate="2026-10-01"
      />,
    );
    // 第二个 grid-cols-7 才是日期网格；第一个是星期表头。
    const grids = container.querySelectorAll('.grid-cols-7');
    const dayGrid = grids[1];
    const blanks = Array.from(dayGrid?.children ?? []).filter(
      (cell) => cell.tagName === 'DIV' && cell.textContent === '',
    );
    expect(blanks).toHaveLength(4);
  });

  it('节气与法定假日落在对应日期格里', () => {
    const { container } = render(
      <LaohuangliMonthStrip
        year={2026}
        month={10}
        days={daysOfOctober(1)}
        currentDate="2026-10-01"
      />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('寒露');
    expect(text).toContain('国庆节');
  });
});

describe('LaohuangliNav（黄历翻页条）', () => {
  it('给出前一天 / 今天 / 后一天的链接', () => {
    const { container } = render(<LaohuangliNav date="2026-10-01" today="2026-10-01" />);
    const hrefs = Array.from(container.querySelectorAll('a')).map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('/almanac/2026-09-30');
    expect(hrefs).toContain('/almanac/2026-10-01');
    expect(hrefs).toContain('/almanac/2026-10-02');
  });

  it('跨年时前后一天也算得对', () => {
    const { container } = render(<LaohuangliNav date="2026-01-01" today="2026-01-01" />);
    const hrefs = Array.from(container.querySelectorAll('a')).map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('/almanac/2025-12-31');
    expect(hrefs).toContain('/almanac/2026-01-02');
  });

  it('月份切换指向相邻月份的 1 号', () => {
    const { container } = render(<LaohuangliNav date="2026-10-15" today="2026-10-15" />);
    const hrefs = Array.from(container.querySelectorAll('a')).map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('/almanac/2026-09-01');
    expect(hrefs).toContain('/almanac/2026-11-01');
  });

  it('正在看的就是今天时，「今天」按钮高亮', () => {
    const { container } = render(<LaohuangliNav date="2026-10-01" today="2026-10-01" />);
    const todayLink = Array.from(container.querySelectorAll('a')).find(
      (l) => l.textContent === '今天',
    );
    expect(todayLink?.className).toContain('bg-holiday-legal/10');
  });

  it('看的是别的日期时，「今天」按钮不高亮', () => {
    const { container } = render(<LaohuangliNav date="2026-10-01" today="2026-10-05" />);
    const todayLink = Array.from(container.querySelectorAll('a')).find(
      (l) => l.textContent === '今天',
    );
    expect(todayLink?.className).not.toContain('bg-holiday-legal/10');
  });

  it('给出可直接跳到某一天的日期选择器', () => {
    const { container } = render(<LaohuangliNav date="2026-10-01" today="2026-10-01" />);
    const picker = container.querySelector('input[type="date"]');
    expect(picker?.getAttribute('aria-label')).toBe('选择日期');
    expect((picker as HTMLInputElement).value).toBe('2026-10-01');
  });
});
