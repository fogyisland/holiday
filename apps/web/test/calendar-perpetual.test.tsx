import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { CalendarDayCell } from '../src/components/calendar/perpetual/CalendarDayCell';
import { CalendarYearGrid } from '../src/components/calendar/perpetual/CalendarYearGrid';
import { buildMonthCells, shiftMonth, monthPath, WEEKDAY_LABELS } from '../src/lib/calendar';
import type { CalendarDay } from '../src/lib/api';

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

describe('buildMonthCells', () => {
  it('按星期几给首日补空格', () => {
    // 2026-10-01 是周四 → 前面补 4 个空格（周日/周一/周二/周三）。
    const cells = buildMonthCells([
      makeDay({ date: '2026-10-01' }),
      makeDay({ date: '2026-10-02' }),
    ]);
    expect(cells).toHaveLength(6);
    expect(cells[0]).toBeNull();
    expect(cells[3]).toBeNull();
    expect(cells[4]?.date).toBe('2026-10-01');
    expect(cells[5]?.date).toBe('2026-10-02');
  });

  it('周日开头的月份不补空格', () => {
    // 2026-11-01 是周日。
    const cells = buildMonthCells([makeDay({ date: '2026-11-01' })]);
    expect(cells[0]?.date).toBe('2026-11-01');
  });
});

describe('shiftMonth', () => {
  it('跨年进位', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 });
  });
});

describe('monthPath', () => {
  it('月份始终补零为两位，匹配 /calendar/[year]/[month] 路由校验', () => {
    expect(monthPath(2026, 1)).toBe('/calendar/2026/01');
    expect(monthPath(2026, 9)).toBe('/calendar/2026/09');
    expect(monthPath(2026, 10)).toBe('/calendar/2026/10');
  });
});

describe('CalendarDayCell', () => {
  it('渲染公历日号与农历日', () => {
    const { container } = render(
      <CalendarDayCell day={makeDay()} selected={false} onSelect={() => {}} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('1');
    expect(text).toContain('廿一');
  });

  it('农历初一显示月名而不是「初一」', () => {
    const day = makeDay({
      lunar: { ...makeDay().lunar, lunarDay: 1, dayZh: '初一' },
    });
    const { container } = render(
      <CalendarDayCell day={day} selected={false} onSelect={() => {}} />,
    );
    expect(container.textContent).toContain('八月');
    expect(container.textContent).not.toContain('初一');
  });

  it('显示节气名', () => {
    const { container } = render(
      <CalendarDayCell
        day={makeDay({ solarTerm: '寒露' })}
        selected={false}
        onSelect={() => {}}
      />,
    );
    expect(container.textContent).toContain('寒露');
  });

  it('显示法定假日名称', () => {
    const { container } = render(
      <CalendarDayCell day={makeDay()} selected={false} onSelect={() => {}} />,
    );
    expect(container.textContent).toContain('国庆节');
  });

  it('调休补班日显示「班」', () => {
    const day = makeDay({
      dayType: 'work',
      isLegalHoliday: false,
      isMakeupWork: true,
      holidayName: null,
    });
    const { container } = render(
      <CalendarDayCell day={day} selected={false} onSelect={() => {}} />,
    );
    expect(container.textContent).toContain('班');
  });

  it('无障碍标签包含公历、农历与假日信息', () => {
    const { container } = render(
      <CalendarDayCell day={makeDay()} selected={false} onSelect={() => {}} />,
    );
    const button = container.querySelector('button');
    expect(button?.getAttribute('aria-label')).toContain('2026-10-01');
    expect(button?.getAttribute('aria-label')).toContain('星期四');
    expect(button?.getAttribute('aria-label')).toContain('国庆节');
  });

  it('点击时回传日期', () => {
    let clicked: string | null = null;
    const { container } = render(
      <CalendarDayCell day={makeDay()} selected={false} onSelect={(d) => (clicked = d)} />,
    );
    container.querySelector('button')?.click();
    expect(clicked).toBe('2026-10-01');
  });

  it('选中态用 aria-current="date"，不用 aria-pressed', () => {
    // aria-pressed 的语义是「可切换的开关按钮」：读屏会把 365 个日期格
    // 念成 365 个「按钮 已按下/未按下」，而不是「已选中 10 月 1 日」。
    const { container: selectedBox } = render(
      <CalendarDayCell day={makeDay()} selected onSelect={() => {}} />,
    );
    const selectedButton = selectedBox.querySelector('button');
    expect(selectedButton?.getAttribute('aria-current')).toBe('date');
    expect(selectedButton?.hasAttribute('aria-pressed')).toBe(false);

    const { container: plainBox } = render(
      <CalendarDayCell day={makeDay()} selected={false} onSelect={() => {}} />,
    );
    const plainButton = plainBox.querySelector('button');
    expect(plainButton?.hasAttribute('aria-current')).toBe(false);
    expect(plainButton?.hasAttribute('aria-pressed')).toBe(false);
  });
});

describe('CalendarYearGrid', () => {
  it('渲染 12 个月', () => {
    const days: CalendarDay[] = [];
    for (let month = 1; month <= 12; month++) {
      days.push(
        makeDay({
          date: `2026-${String(month).padStart(2, '0')}-01`,
          dayType: 'work',
          isLegalHoliday: false,
          holidayName: null,
        }),
      );
    }
    const { container } = render(<CalendarYearGrid year={2026} days={days} />);
    const headings = container.querySelectorAll('h3');
    expect(headings).toHaveLength(12);
    expect(headings[0]?.textContent).toContain('2026 年 1 月');
  });

  it('星期表头为七日', () => {
    const { container } = render(<CalendarYearGrid year={2026} days={[makeDay()]} />);
    const labels = Array.from(container.querySelectorAll('div'))
      .map((d) => d.textContent)
      .filter((t) => t && WEEKDAY_LABELS.includes(t as (typeof WEEKDAY_LABELS)[number]));
    expect(new Set(labels)).toEqual(new Set(WEEKDAY_LABELS));
  });
});
