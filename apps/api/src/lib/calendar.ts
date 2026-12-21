import type { DataStore } from '@holiday/db';
import type { Day, Source } from '@holiday/shared';
import { dateRange } from '@holiday/shared';
import { generateDaysForYear } from '@holiday/shared/holiday-rules';
import {
  getLunarDateInfo,
  getSolarTermsOfYear,
  type LunarDateInfo,
} from '@holiday/shared/lunar';

/**
 * 万年历数据装配层（异步，支持 MySQL / SQLite 存储）。
 */

export interface CalendarDay {
  date: string;
  weekday: string;
  weekdayZh: string;
  dayType: Day['dayType'];
  isLegalHoliday: boolean;
  isObservedOff: boolean;
  isMakeupWork: boolean;
  holidayName: string | null;
  payMultiplier: number;
  source: Source;
  fromDatabase: boolean;
  lunar: LunarDateInfo;
  solarTerm: string | null;
  festivals: string[];
  otherFestivals: string[];
}

const WEEKDAY_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const WEEKDAY_ZH = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
] as const;

/** 某一天是周几（0=周日）。用 UTC 午夜，避免本地时区把日期挪走。 */
function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** 取某年的全部 Day 条目：数据库优先，没有则规则引擎现算。 */
export async function resolveYearDays(
  db: DataStore,
  year: number,
): Promise<{ days: Day[]; fromDatabase: boolean }> {
  const stored = await db.getDaysByYear(year);
  if (stored.length > 0) {
    return { days: stored, fromDatabase: true };
  }
  return { days: generateDaysForYear(year), fromDatabase: false };
}

/**
 * 取区间内的 Day 条目：数据库里有的用数据库，缺的日期由规则引擎补上。
 *
 * 与 `resolveYearDays` 同样的「数据库优先、规则引擎兜底」口径——未采集年份
 * 不再返回空数组，避免 `/days?year=2028` 或跨年区间出现「有几天没几天」。
 */
export async function resolveDaysRange(
  db: DataStore,
  from: string,
  to: string,
): Promise<{ days: Day[]; fromDatabase: boolean }> {
  const stored = await db.getDaysRange(from, to);
  const byDate = new Map(stored.map((d) => [d.date, d] as const));
  const dates = dateRange(from, to);
  const missing = dates.filter((d) => !byDate.has(d));
  if (missing.length === 0) {
    return { days: dates.map((d) => byDate.get(d)!), fromDatabase: stored.length > 0 };
  }
  const years = Array.from(new Set(missing.map((d) => Number(d.slice(0, 4)))));
  const generated = new Map<string, Day>();
  for (const year of years) {
    for (const day of generateDaysForYear(year)) {
      if (day.date >= from && day.date <= to) generated.set(day.date, day);
    }
  }
  const days = dates
    .map((d) => byDate.get(d) ?? generated.get(d))
    .filter((d): d is Day => Boolean(d));
  return { days, fromDatabase: stored.length > 0 };
}

/** 装配某一天的万年历视图（纯计算，同步）。 */
export function buildCalendarDay(
  day: Day,
  fromDatabase: boolean,
  solarTerms: ReadonlyMap<string, string>,
): CalendarDay {
  const lunar = getLunarDateInfo(day.date);
  const index = weekdayIndex(day.date);
  return {
    date: day.date,
    weekday: WEEKDAY_EN[index] ?? 'Unknown',
    weekdayZh: WEEKDAY_ZH[index] ?? '未知',
    dayType: day.dayType,
    isLegalHoliday: day.isLegalHoliday,
    isObservedOff: day.isObservedOff,
    isMakeupWork: day.isMakeupWork,
    holidayName: day.holidayName,
    payMultiplier: day.payMultiplier,
    source: day.source,
    fromDatabase,
    lunar,
    solarTerm: solarTerms.get(day.date) ?? null,
    festivals: lunar.festivals,
    otherFestivals: lunar.otherFestivals,
  };
}

/** 装配整年的万年历视图。 */
export async function buildCalendarYear(
  db: DataStore,
  year: number,
): Promise<{
  days: CalendarDay[];
  solarTerms: Array<{ date: string; name: string }>;
  fromDatabase: boolean;
}> {
  const { days, fromDatabase } = await resolveYearDays(db, year);
  const terms = getSolarTermsOfYear(year);
  const solarTerms = new Map(terms.map((t) => [t.date, t.name] as const));
  return {
    days: days.map((day) => buildCalendarDay(day, fromDatabase, solarTerms)),
    solarTerms: terms,
    fromDatabase,
  };
}

/** 装配某年某月的万年历视图（只读该月日条目，缺失日期由规则引擎补齐）。 */
export async function buildCalendarMonth(
  db: DataStore,
  year: number,
  month: number,
): Promise<{
  days: CalendarDay[];
  solarTerms: Array<{ date: string; name: string }>;
  fromDatabase: boolean;
}> {
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  const first = `${prefix}01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const last = `${prefix}${String(lastDay).padStart(2, '0')}`;
  const { days: rows, fromDatabase } = await resolveDaysRange(db, first, last);
  const terms = getSolarTermsOfYear(year).filter((t) => t.date.startsWith(prefix));
  const solarTerms = new Map(terms.map((t) => [t.date, t.name] as const));
  return {
    days: rows.map((day) => buildCalendarDay(day, fromDatabase, solarTerms)),
    solarTerms: terms,
    fromDatabase,
  };
}
