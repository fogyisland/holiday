import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { DayCell } from '../src/components/calendar/DayCell';
import { MonthGrid } from '../src/components/calendar/MonthGrid';
import { YearCalendar } from '../src/components/calendar/YearCalendar';
import type { Day } from '@holiday/shared';

function baseDay(overrides: Partial<Day> = {}): Day {
  return {
    date: '2026-10-01',
    year: 2026,
    isLegalHoliday: true,
    isObservedOff: false,
    isMakeupWork: false,
    holidayName: '国庆节',
    dayType: 'legal',
    payMultiplier: 3,
    source: 'official',
    sourceUrl: null,
    notes: null,
    ...overrides,
  };
}

describe('DayCell', () => {
  it('renders a makeup workday distinctly from a plain workday', () => {
    const plain = baseDay({
      date: '2026-04-25',
      holidayName: null,
      isLegalHoliday: false,
      isMakeupWork: false,
      dayType: 'work',
    });
    const makeup = baseDay({
      date: '2026-04-26',
      holidayName: null,
      isLegalHoliday: false,
      isMakeupWork: true,
      dayType: 'work',
    });

    const { container: plainC } = render(<DayCell day={plain} />);
    const { container: makeupC } = render(<DayCell day={makeup} />);

    const plainRoot = plainC.firstElementChild as HTMLElement;
    const makeupRoot = makeupC.firstElementChild as HTMLElement;

    // Makeup cell must look visually distinct (different classes / different label)
    expect(makeupRoot.className).not.toBe(plainRoot.className);
    expect(makeupC.textContent).toContain('班');
    expect(plainC.textContent).not.toContain('班');
  });

  it('renders the holiday name for a legal holiday', () => {
    const { container } = render(<DayCell day={baseDay()} />);
    expect(container.textContent).toContain('国庆节');
  });

  it('renders a 休 label for an observed-off rest day with no holiday name', () => {
    const day = baseDay({
      date: '2026-10-03',
      holidayName: null,
      isLegalHoliday: false,
      isObservedOff: true,
      dayType: 'rest',
    });
    const { container } = render(<DayCell day={day} />);
    expect(container.textContent).toContain('休');
  });
});

describe('MonthGrid', () => {
  it('places the 1st of January 2026 in the Thursday column', () => {
    // 2026-01-01 is a Thursday (col index 4 in 日 一 二 三 四 五 六)
    const days: Day[] = [baseDay({
      date: '2026-01-01',
      year: 2026,
      dayType: 'work',
      isLegalHoliday: false,
      holidayName: null,
    })];
    const { container } = render(<MonthGrid year={2026} month={1} days={days} />);
    const cells = container.querySelectorAll('.grid-cols-7 > div');
    // 7 weekday headers (日 一 二 三 四 五 六) + 4 padding cells + 1 day cell
    // The 1st should be at overall index 7 (headers) + 4 (padding) = 11
    const firstDay = cells[11];
    expect(firstDay?.textContent).toContain('1');
  });

  it('places the 1st of October 2026 in the Thursday column (col offset 4, so idx 11)', () => {
    // 2026-10-01 is a Thursday
    const days: Day[] = [baseDay({ date: '2026-10-01' })];
    const { container } = render(<MonthGrid year={2026} month={10} days={days} />);
    const cells = container.querySelectorAll('.grid-cols-7 > div');
    const firstDay = cells[11];
    expect(firstDay?.textContent).toContain('1');
  });

  it('places the 1st of February 2026 in the Sunday column (col offset 0, so idx 7)', () => {
    // 2026-02-01 is a Sunday
    const days: Day[] = [baseDay({
      date: '2026-02-01',
      year: 2026,
      dayType: 'work',
      isLegalHoliday: false,
      holidayName: null,
    })];
    const { container } = render(<MonthGrid year={2026} month={2} days={days} />);
    const cells = container.querySelectorAll('.grid-cols-7 > div');
    const firstDay = cells[7];
    expect(firstDay?.textContent).toContain('1');
  });

  it('tolerates unsorted input', () => {
    const days: Day[] = [
      baseDay({ date: '2026-01-03', dayType: 'work', isLegalHoliday: false, holidayName: null }),
      baseDay({ date: '2026-01-01', dayType: 'work', isLegalHoliday: false, holidayName: null }),
      baseDay({ date: '2026-01-02', dayType: 'work', isLegalHoliday: false, holidayName: null }),
    ];
    const { container } = render(<MonthGrid year={2026} month={1} days={days} />);
    const cells = container.querySelectorAll('.grid-cols-7 > div');
    // 2026-01-01 = Thursday (idx 11), 02 = Friday (12), 03 = Saturday (13)
    expect(cells[11]?.textContent).toContain('1');
    expect(cells[12]?.textContent).toContain('2');
    expect(cells[13]?.textContent).toContain('3');
  });

  it('leaves weekday column empty when a day is missing for that date', () => {
    // Only provide 01 and 03 — 02 should be an empty cell, not 03 shifted into 02's slot.
    const days: Day[] = [
      baseDay({ date: '2026-01-01', dayType: 'work', isLegalHoliday: false, holidayName: null }),
      baseDay({ date: '2026-01-03', dayType: 'work', isLegalHoliday: false, holidayName: null }),
    ];
    const { container } = render(<MonthGrid year={2026} month={1} days={days} />);
    const cells = container.querySelectorAll('.grid-cols-7 > div');
    // idx 11 = 01, 12 should be empty (placeholder), 13 = 03
    expect(cells[11]?.textContent).toContain('1');
    expect(cells[12]?.textContent ?? '').toBe('');
    expect(cells[13]?.textContent).toContain('3');
  });
});

describe('YearCalendar', () => {
  it('renders 12 month grids', () => {
    // Provide one day in each month so each grid has at least one cell
    const days: Day[] = Array.from({ length: 12 }, (_, i) => {
      const month = String(i + 1).padStart(2, '0');
      return baseDay({
        date: `2026-${month}-01`,
        year: 2026,
        dayType: 'work',
        isLegalHoliday: false,
        holidayName: null,
      });
    });
    const { container } = render(<YearCalendar year={2026} days={days} />);
    const monthHeaders = container.querySelectorAll('h3');
    expect(monthHeaders).toHaveLength(12);
    expect(monthHeaders[0]?.textContent).toContain('2026');
    expect(monthHeaders[0]?.textContent).toContain('1');
  });
});
