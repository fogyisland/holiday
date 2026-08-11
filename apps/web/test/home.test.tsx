import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { TodaySnapshot } from '../src/components/home/TodaySnapshot';
import { TodayAlmanac } from '../src/components/home/TodayAlmanac';
import { UpcomingHolidays } from '../src/components/home/UpcomingHolidays';
import type { Almanac, Day } from '@holiday/shared';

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

describe('TodaySnapshot', () => {
  it('renders the holiday name for a legal holiday', () => {
    const { container } = render(
      <TodaySnapshot today={baseDay()} weekday="Thursday" nextHoliday={null} />
    );
    expect(container.textContent).toContain('国庆节');
  });

  it('falls back to "今日工作日" when holidayName is null', () => {
    const day = baseDay({ dayType: 'work', holidayName: null, isLegalHoliday: false });
    const { container } = render(
      <TodaySnapshot today={day} weekday="Monday" nextHoliday={null} />
    );
    expect(container.textContent).toContain('今日工作日');
  });

  it('uses the legal Badge variant for dayType="legal"', () => {
    const { container } = render(
      <TodaySnapshot today={baseDay({ dayType: 'legal' })} weekday="Thursday" nextHoliday={null} />
    );
    const badge = container.querySelector('span');
    expect(badge?.className).toContain('bg-holiday-legal/10');
    expect(badge?.textContent).toBe('法定节假日');
  });

  it('uses the rest Badge variant for dayType="rest"', () => {
    const day = baseDay({ dayType: 'rest', holidayName: '休息日', isLegalHoliday: false });
    const { container } = render(
      <TodaySnapshot today={day} weekday="Saturday" nextHoliday={null} />
    );
    const badge = container.querySelector('span');
    expect(badge?.className).toContain('bg-holiday-rest/15');
    expect(badge?.textContent).toBe('休息日');
  });

  it('uses the work Badge variant for dayType="work"', () => {
    const day = baseDay({ dayType: 'work', holidayName: null, isLegalHoliday: false });
    const { container } = render(
      <TodaySnapshot today={day} weekday="Monday" nextHoliday={null} />
    );
    const badge = container.querySelector('span');
    expect(badge?.className).toContain('bg-holiday-work');
    expect(badge?.textContent).toBe('工作日');
  });

  it('omits the countdown when nextHoliday is null', () => {
    const { container } = render(
      <TodaySnapshot today={baseDay()} weekday="Thursday" nextHoliday={null} />
    );
    expect(container.textContent).not.toContain('还有');
  });

  it('renders the countdown when nextHoliday is provided', () => {
    const { container } = render(
      <TodaySnapshot
        today={baseDay()}
        weekday="Thursday"
        nextHoliday={{ date: '2026-10-01', name: '国庆节', daysUntil: 5 }}
      />
    );
    expect(container.textContent).toContain('距 国庆节 还有');
    expect(container.textContent).toContain('5');
  });
});

describe('TodayAlmanac', () => {
  const sampleAlmanac = (overrides: Partial<Almanac> = {}): Almanac => ({
    date: '2026-10-01',
    lunarYear: '丙午',
    lunarMonth: 9,
    lunarDay: 1,
    monthZh: '九月',
    dayZh: '初一',
    ganzhiYear: '丙午',
    ganzhiMonth: '甲戌',
    ganzhiDay: '壬子',
    yi: ['祭祀', '出行'],
    ji: ['动土', '嫁娶'],
    chong: null,
    xingxiu: null,
    jishen: [],
    xiongshen: [],
    caiShen: null,
    xiShen: null,
    fuShen: null,
    pengzu: {},
    source: 'computed',
    ...overrides,
  });

  it('returns null for a null almanac', () => {
    const { container } = render(<TodayAlmanac almanac={null} />);
    expect(container.textContent).toBe('');
  });

  it('renders the lunar date when all parts are present', () => {
    const { container } = render(<TodayAlmanac almanac={sampleAlmanac()} />);
    expect(container.textContent).toContain('丙午');
    expect(container.textContent).toContain('九月');
    expect(container.textContent).toContain('初一');
  });

  it('does NOT render "null" when lunar fields are missing', () => {
    const almanac = sampleAlmanac({ lunarYear: null, monthZh: null, dayZh: null });
    const { container } = render(<TodayAlmanac almanac={almanac} />);
    expect(container.textContent).not.toContain('null');
  });

  it('renders 宜 and 忌 sections with their content', () => {
    const { container } = render(<TodayAlmanac almanac={sampleAlmanac()} />);
    expect(container.textContent).toContain('宜');
    expect(container.textContent).toContain('祭祀');
    expect(container.textContent).toContain('出行');
    expect(container.textContent).toContain('忌');
    expect(container.textContent).toContain('动土');
    expect(container.textContent).toContain('嫁娶');
  });
});

describe('UpcomingHolidays grouping', () => {
  // Use dates well in the future so the "end >= today" filter never drops the test data.
  const farFuture = '2099-01-01';

  it('groups a contiguous multi-day holiday into ONE entry', () => {
    const days: Day[] = [
      baseDay({ date: '2099-04-04', holidayName: '清明节', isLegalHoliday: true }),
      baseDay({ date: '2099-04-05', holidayName: '清明节', isLegalHoliday: true }),
      baseDay({ date: '2099-04-06', holidayName: '清明节', isLegalHoliday: true }),
    ];
    const { container } = render(<UpcomingHolidays days={days} />);
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toContain('清明节');
    expect(items[0]?.textContent).toContain('2099-04-04 ~ 2099-04-06');
  });

  it('does NOT merge two non-contiguous runs that share a name', () => {
    const days: Day[] = [
      baseDay({ date: '2099-05-01', holidayName: '劳动节', isLegalHoliday: true }),
      baseDay({ date: '2099-05-02', holidayName: '劳动节', isLegalHoliday: true }),
      // gap on May 3
      baseDay({ date: '2099-05-04', holidayName: '劳动节', isLegalHoliday: true }),
      baseDay({ date: '2099-05-05', holidayName: '劳动节', isLegalHoliday: true }),
    ];
    const { container } = render(<UpcomingHolidays days={days} />);
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('2099-05-01 ~ 2099-05-02');
    expect(items[1]?.textContent).toContain('2099-05-04 ~ 2099-05-05');
  });

  it('keeps distinct holidays as separate entries even when adjacent by date', () => {
    const days: Day[] = [
      baseDay({ date: '2099-02-10', holidayName: '春节', isLegalHoliday: true }),
      baseDay({ date: '2099-02-11', holidayName: '春节', isLegalHoliday: true }),
      baseDay({ date: '2099-02-12', holidayName: '元宵节', isLegalHoliday: true }),
    ];
    const { container } = render(<UpcomingHolidays days={days} />);
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('春节');
    expect(items[1]?.textContent).toContain('元宵节');
  });

  it('skips non-legal-holiday days', () => {
    const days: Day[] = [
      baseDay({ date: '2099-06-01', holidayName: null, isLegalHoliday: false, dayType: 'work' }),
      baseDay({ date: '2099-06-02', holidayName: '端午节', isLegalHoliday: true }),
    ];
    const { container } = render(<UpcomingHolidays days={days} />);
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toContain('端午节');
  });

  it('handles unsorted input correctly', () => {
    const days: Day[] = [
      baseDay({ date: '2099-04-06', holidayName: '清明节', isLegalHoliday: true }),
      baseDay({ date: '2099-04-04', holidayName: '清明节', isLegalHoliday: true }),
      baseDay({ date: '2099-04-05', holidayName: '清明节', isLegalHoliday: true }),
    ];
    const { container } = render(<UpcomingHolidays days={days} />);
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toContain('2099-04-04 ~ 2099-04-06');
  });
});
