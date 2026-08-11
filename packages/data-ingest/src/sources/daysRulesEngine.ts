import type { Day } from '@holiday/shared';
import { isWeekend } from '@holiday/shared';
import { lunarToSolar, getChuxiDateForSolarYear } from './lunar.js';

interface Rule {
  name: string;
  match: (date: string) => boolean;
  dayType: 'legal' | 'rest';
}

// 固定日期规则（公历）
const FIXED_RULES: Rule[] = [
  { name: '元旦', match: (d) => d.endsWith('-01-01'), dayType: 'legal' },
  { name: '劳动节', match: (d) => d.endsWith('-05-01'), dayType: 'legal' },
  { name: '国庆节', match: (d) => /-10-0[1-7]$/.test(d), dayType: 'legal' },
];

// 农历规则（每年根据农历计算）
function lunarRule(name: string, lunarMonth: number, lunarDay: number, dayType: 'legal' | 'rest', year: number): Rule {
  const date = lunarToSolar(year, lunarMonth, lunarDay);
  return { name, match: (d) => d === date, dayType };
}

/**
 * Generate 365/366 Day entries for a given solar year. All days have source='computed'.
 *
 * Fixes vs. brief:
 *  - Loop uses Date.UTC(year, 0, 1) to (year, 11, 31) and slices toISOString()
 *    directly. The brief's `+08:00` form shifted ISO dates off by one (the first
 *    iteration would emit the previous year's Dec 31).
 *  - 除夕 is computed via getChuxiDateForSolarYear, which handles both the
 *    29-vs-30 day lunar month and the lunar/solar year-crossing case.
 */
export function generateDaysForYear(year: number): Day[] {
  const chuxiDate = getChuxiDateForSolarYear(year);

  const rules: Rule[] = [
    ...FIXED_RULES,
    lunarRule('春节', 1, 1, 'legal', year), // 农历正月初一
    { name: '除夕', match: (d) => d === chuxiDate, dayType: 'legal' },
    lunarRule('清明节', 4, 5, 'legal', year), // 清明节按阳历 4/5
    lunarRule('端午节', 5, 5, 'legal', year),
    lunarRule('中秋节', 8, 15, 'legal', year),
  ];

  const days: Day[] = [];

  // Iterate using UTC midnight to avoid timezone-shifted ISO date strings.
  for (let t = Date.UTC(year, 0, 1); t <= Date.UTC(year, 11, 31); t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const matched = rules.find((r) => r.match(date));

    let dayType: 'work' | 'rest' | 'legal';
    let holidayName: string | null = null;
    let isLegalHoliday = false;
    let isObservedOff = false;

    if (matched?.dayType === 'legal') {
      dayType = 'legal';
      holidayName = matched.name;
      isLegalHoliday = true;
    } else if (isWeekend(date)) {
      dayType = 'rest';
      isObservedOff = true;
    } else {
      dayType = 'work';
    }

    days.push({
      date,
      year,
      isLegalHoliday,
      isObservedOff,
      isMakeupWork: false,
      holidayName,
      dayType,
      payMultiplier: dayType === 'legal' ? 3 : dayType === 'rest' ? 2 : 1,
      source: 'computed',
      sourceUrl: null,
      notes: '由规则引擎生成，T+2 暂定',
    });
  }

  return days;
}
