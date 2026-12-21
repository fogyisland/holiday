import { describe, it, expect } from 'vitest';
import {
  chineseDayName,
  chineseMonthName,
  getAlmanacDetail,
  getChuxiDateForSolarYear,
  getLunarDateInfo,
  getSolarTermDate,
  getSolarTermsOfYear,
  isSupportedLunarYear,
  lastDayOfLunarMonth,
  lunarToSolar,
  parseIsoDate,
} from '../src/lunar.js';
import {
  generateDaysForYear,
  statutoryHolidayCount,
} from '../src/holidayRules.js';

describe('parseIsoDate', () => {
  it('接受合法日期', () => {
    expect(parseIsoDate('2026-10-01')).toEqual({ year: 2026, month: 10, day: 1 });
  });

  it('拒绝形状不对的字符串', () => {
    expect(parseIsoDate('2026-1-1')).toBeNull();
    expect(parseIsoDate('not-a-date')).toBeNull();
  });

  it('拒绝形状对但不存在的日期', () => {
    // 2026-02-30 会被 Date 规范化成 3-2，round-trip 不相等即非法。
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
  });
});

describe('isSupportedLunarYear', () => {
  it('限定在 1900–2100', () => {
    expect(isSupportedLunarYear(1900)).toBe(true);
    expect(isSupportedLunarYear(2100)).toBe(true);
    expect(isSupportedLunarYear(1899)).toBe(false);
    expect(isSupportedLunarYear(2101)).toBe(false);
    expect(isSupportedLunarYear(2026.5)).toBe(false);
  });
});

describe('chineseDayName / chineseMonthName', () => {
  it('农历日的十位读法', () => {
    expect(chineseDayName(1)).toBe('初一');
    expect(chineseDayName(9)).toBe('初九');
    expect(chineseDayName(10)).toBe('初十');
    expect(chineseDayName(11)).toBe('十一');
    expect(chineseDayName(19)).toBe('十九');
    expect(chineseDayName(20)).toBe('二十');
    expect(chineseDayName(21)).toBe('廿一');
    expect(chineseDayName(29)).toBe('廿九');
    expect(chineseDayName(30)).toBe('三十');
  });

  it('与 lunar-javascript 的读法逐字一致', async () => {
    // 两边一旦漂移，用户看到的日历和 API 返回的农历就对不上。
    const { Solar } = await import('lunar-javascript');
    const lastDay = lastDayOfLunarMonth(2026, 1);
    for (let day = 1; day <= lastDay; day++) {
      const [y, m, d] = lunarToSolar(2026, 1, day).split('-').map(Number) as [
        number,
        number,
        number,
      ];
      const actual = Solar.fromYmd(y, m, d).getLunar().getDayInChinese();
      expect(chineseDayName(day), `农历 2026 年 1 月 ${day} 日`).toBe(actual);
    }
  });

  it('农历月的读法与闰月', () => {
    expect(chineseMonthName(1, false)).toBe('正月');
    expect(chineseMonthName(8, false)).toBe('八月');
    expect(chineseMonthName(11, false)).toBe('冬月');
    expect(chineseMonthName(12, false)).toBe('腊月');
    expect(chineseMonthName(-4, true)).toBe('闰四月');
  });
});

describe('getLunarDateInfo', () => {
  it('给出农历年月日、干支与生肖', () => {
    const info = getLunarDateInfo('2026-10-01');
    expect(info.lunarYear).toBe(2026);
    expect(info.lunarMonth).toBe(8);
    expect(info.lunarDay).toBe(21);
    expect(info.monthZh).toBe('八月');
    expect(info.dayZh).toBe('廿一');
    expect(info.ganzhiYear).toBe('丙午');
    expect(info.ganzhiMonth).toBe('丁酉');
    expect(info.ganzhiDay).toBe('戊申');
    expect(info.shengXiao).toBe('马');
  });

  it('闰月标记为真并读作「闰X月」', () => {
    // 2020 年闰四月初一 = 2020-05-23。
    const info = getLunarDateInfo('2020-05-23');
    expect(info.isLeapMonth).toBe(true);
    expect(info.lunarMonth).toBe(4);
    expect(info.monthZh).toBe('闰四月');
  });

  it('传统节日带在结果里', () => {
    expect(getLunarDateInfo('2026-02-17').festivals).toContain('春节');
  });

  it('越界年份抛错', () => {
    expect(() => getLunarDateInfo('1899-12-31')).toThrow(RangeError);
  });

  it('非法日期抛错', () => {
    expect(() => getLunarDateInfo('2026-02-30')).toThrow(RangeError);
  });
});

describe('getAlmanacDetail', () => {
  it('给出宜忌、冲煞与方位', () => {
    const detail = getAlmanacDetail('2026-10-01');
    expect(detail.yi.length).toBeGreaterThan(0);
    expect(detail.ji.length).toBeGreaterThan(0);
    expect(detail.chong).toMatch(/^冲.煞.$/);
    expect(detail.sha.length).toBeGreaterThan(0);
    expect(detail.xiu.length).toBeGreaterThan(0);
    expect(detail.pengZuGan.length).toBeGreaterThan(0);
    expect(detail.pengZuZhi.length).toBeGreaterThan(0);
  });
});

describe('getSolarTermsOfYear', () => {
  it('某公历年有 24 个节气，且按日期升序', () => {
    const terms = getSolarTermsOfYear(2026);
    expect(terms).toHaveLength(24);
    const dates = terms.map((t) => t.date);
    expect([...dates].sort()).toEqual(dates);
    expect(terms.every((t) => t.date.startsWith('2026-'))).toBe(true);
  });

  it('清明落在 4 月 4 日或 5 日', () => {
    expect(getSolarTermDate(2026, '清明')).toBe('2026-04-05');
    expect(getSolarTermDate(2025, '清明')).toBe('2025-04-04');
  });

  it('越界年份抛错', () => {
    expect(() => getSolarTermsOfYear(2101)).toThrow(RangeError);
  });
});

describe('lunarToSolar / lastDayOfLunarMonth / getChuxiDateForSolarYear', () => {
  it('农历正月初一对应公历春节', () => {
    expect(lunarToSolar(2026, 1, 1)).toBe('2026-02-17');
  });

  it('农历月长 29 或 30 天', () => {
    expect([29, 30]).toContain(lastDayOfLunarMonth(2026, 1));
  });

  it('除夕落在春节前一天', () => {
    expect(getChuxiDateForSolarYear(2026)).toBe('2026-02-16');
  });
});

describe('generateDaysForYear（规则引擎）', () => {
  it('平年 365 天、闰年 366 天', () => {
    expect(generateDaysForYear(2026)).toHaveLength(365);
    expect(generateDaysForYear(2028)).toHaveLength(366);
  });

  it('清明节取节气当天，而不是农历四月初五', () => {
    const days = generateDaysForYear(2026);
    const qingming = days.find((d) => d.holidayName === '清明节');
    expect(qingming?.date).toBe('2026-04-05');
  });

  it('春节按 2024 修订版法定四天（除夕至初三）', () => {
    const days = generateDaysForYear(2026);
    const spring = days.filter((d) => d.holidayName === '春节');
    expect(spring.map((d) => d.date)).toEqual(['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19']);
    expect(spring.every((d) => d.dayType === 'legal')).toBe(true);
    expect(spring.every((d) => d.payMultiplier === 3)).toBe(true);

    // 除夕自 2025-01-01 起是法定节假日（2024 修订版，国务院令第 795 号）。
    const chuxi = days.find((d) => d.date === '2026-02-16');
    expect(chuxi?.dayType).toBe('legal');
    expect(chuxi?.isLegalHoliday).toBe(true);
  });

  it('全年法定节假日 2026 年共 13 天', () => {
    const days = generateDaysForYear(2026);
    expect(days.filter((d) => d.isLegalHoliday)).toHaveLength(13);
    expect(statutoryHolidayCount(2026)).toBe(13);
  });

  it('口径分界：2024 年仍按 2013 版 11 天算，不会把除夕抬成法定假日', () => {
    // 历史年份必须按当年法规重算，否则会把不属于法定假日的日子算成 3 倍。
    const days = generateDaysForYear(2024);
    expect(days.filter((d) => d.isLegalHoliday)).toHaveLength(11);
    expect(statutoryHolidayCount(2024)).toBe(11);
    // 2024 年除夕为 2024-02-09，旧口径下不是法定节假日。
    expect(days.find((d) => d.date === '2024-02-09')?.isLegalHoliday).toBe(false);
    // 旧口径下 5 月 2 日也不是。
    expect(days.find((d) => d.date === '2024-05-02')?.isLegalHoliday).toBe(false);
  });

  it('2025 年起劳动节为 5 月 1、2 日两天', () => {
    const days = generateDaysForYear(2025);
    const labour = days.filter((d) => d.holidayName === '劳动节' && d.isLegalHoliday);
    expect(labour.map((d) => d.date)).toEqual(['2025-05-01', '2025-05-02']);
  });

  it('规则引擎不造调休补班日', () => {
    const days = generateDaysForYear(2026);
    expect(days.some((d) => d.isMakeupWork)).toBe(false);
    expect(days.every((d) => d.source === 'computed')).toBe(true);
  });

  it('周末为休息日，倍数 2', () => {
    const days = generateDaysForYear(2026);
    const saturday = days.find((d) => d.date === '2026-01-24');
    expect(saturday?.dayType).toBe('rest');
    expect(saturday?.payMultiplier).toBe(2);
  });
});
