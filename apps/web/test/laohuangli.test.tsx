import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Laohuangli } from '../src/components/almanac/Laohuangli';
import { LaohuangliMonthStrip } from '../src/components/almanac/LaohuangliMonthStrip';
import type { AlmanacDetail, CalendarDay } from '../src/lib/api';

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
    source: 'official',
    fromDatabase: true,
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

function makeAlmanac(overrides: Partial<AlmanacDetail> = {}): AlmanacDetail {
  return {
    date: '2026-10-01',
    yi: ['冠笄', '沐浴', '出行'],
    ji: ['嫁娶', '开市'],
    jiShen: ['天赦', '王日'],
    xiongSha: ['游祸', '血支'],
    chong: '冲虎煞南',
    sha: '南',
    xiu: '奎',
    xiShen: '东南',
    fuShen: '东北',
    caiShen: '正北',
    pengZuGan: '戊不受田田主不祥',
    pengZuZhi: '申不安床鬼祟入房',
    naYin: '大驿土',
    zhiXing: '闭',
    tianShen: '白虎',
    tianShenType: '黑道',
    tianShenLuck: '凶',
    festivals: [],
    otherFestivals: [],
    ...overrides,
  };
}

describe('Laohuangli（老黄历版面）', () => {
  it('日期头给出公历、星期与农历', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('2026 年');
    expect(text).toContain('10 月');
    expect(text).toContain('1 日');
    expect(text).toContain('星期四');
    expect(text).toContain('农历八月廿一');
  });

  it('给出干支生肖与冲煞', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('丙午');
    expect(text).toContain('马');
    expect(text).toContain('冲虎煞南');
  });

  it('宜忌分左右两栏并使用语义色', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    expect(container.querySelector('.text-holiday-yi')?.textContent).toBe('宜');
    expect(container.querySelector('.text-holiday-ji')?.textContent).toBe('忌');
    expect(container.textContent).toContain('冠笄');
    expect(container.textContent).toContain('嫁娶');
  });

  it('列出财神、喜神、福神方位', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('财神');
    expect(text).toContain('正北');
    expect(text).toContain('喜神');
    expect(text).toContain('东南');
    expect(text).toContain('福神');
    expect(text).toContain('东北');
  });

  it('给出值神、星宿、纳音与胎神方位', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('值神');
    expect(text).toContain('闭');
    expect(text).toContain('白虎');
    expect(text).toContain('星宿');
    expect(text).toContain('奎');
    expect(text).toContain('纳音');
    expect(text).toContain('大驿土');
    expect(text).toContain('胎神方位');
  });

  it('吉神宜趋与凶煞宜忌分栏展示', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('吉神宜趋');
    expect(text).toContain('天赦');
    expect(text).toContain('凶煞宜忌');
    expect(text).toContain('血支');
  });

  it('彭祖百忌分天干地支两行', () => {
    const { container } = render(
      <Laohuangli day={makeDay()} almanac={makeAlmanac()} />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('彭祖百忌');
    expect(text).toContain('天干');
    expect(text).toContain('戊不受田田主不祥');
    expect(text).toContain('地支');
    expect(text).toContain('申不安床鬼祟入房');
  });

  it('标出节气与节日', () => {
    const day = makeDay({
      solarTerm: '寒露',
      festivals: ['重阳节'],
    });
    const { container } = render(<Laohuangli day={day} almanac={makeAlmanac()} />);
    const text = container.textContent ?? '';
    expect(text).toContain('寒露');
    expect(text).toContain('重阳节');
  });

  it('任何字段为空都不渲染出 "null"', () => {
    const almanac = makeAlmanac({
      yi: [],
      ji: [],
      jiShen: [],
      xiongSha: [],
      chong: '',
      sha: '',
      xiu: '',
      xiShen: '',
      fuShen: '',
      caiShen: '',
      pengZuGan: '',
      pengZuZhi: '',
      naYin: '',
      zhiXing: '',
      tianShen: '',
      tianShenType: '',
      tianShenLuck: '',
    });
    const { container } = render(<Laohuangli day={makeDay()} almanac={almanac} />);
    expect(container.textContent).not.toContain('null');
    expect(container.textContent).toContain('宜');
    expect(container.textContent).toContain('忌');
  });
});

describe('LaohuangliMonthStrip（本月日历总表）', () => {
  it('按星期排布当月每一天，并可点击', () => {
    const days: CalendarDay[] = [];
    for (let i = 1; i <= 3; i++) {
      days.push(makeDay({ date: `2026-10-0${i}` }));
    }
    const { container } = render(
      <LaohuangliMonthStrip year={2026} month={10} days={days} currentDate="2026-10-01" />,
    );
    expect(container.textContent).toContain('2026 年 10 月日历');
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(3);
    expect(links[0]?.getAttribute('href')).toBe('/almanac/2026-10-01');
  });

  it('标出节气与法定假日', () => {
    const days = [
      makeDay({ date: '2026-10-01', solarTerm: '寒露', holidayName: '国庆节' }),
    ];
    const { container } = render(
      <LaohuangliMonthStrip year={2026} month={10} days={days} currentDate="2026-10-01" />,
    );
    const text = container.textContent ?? '';
    expect(text).toContain('寒露');
    expect(text).toContain('国庆节');
  });
});
