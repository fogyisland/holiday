import type { CalendarDay } from './api';

/**
 * 万年历的纯计算工具。
 *
 * 与 `lib/date.ts` 分开：这个文件里的函数都服务于「月视图怎么排」，
 * 而 `lib/date.ts` 服务于「今天是哪天」。两者都碰日期，但职责不同——
 * 万年历要处理的是**任意年份**的排布，不是北京时间的今天。
 */

/** 星期表头（一=周一开始排版？否：中文日历以周日为首列）。 */
export const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;

/**
 * 万年历支持的年份区间。
 *
 * 与 `lib/years.ts` 的 `MIN_YEAR`/`MAX_YEAR` **不同**：那边限的是
 * 「有官方节假日数据的年份」（1950 起），这边限的是「农历换算可信的年份」
 * （`lunar-javascript` 的有效区间 1900 起）。两者服务不同的页面，
 * 混用会让 1900–1949 年的万年历打不开。
 */
export const CALENDAR_MIN_YEAR = 1900;
export const CALENDAR_MAX_YEAR = 2100;

/** 年份是否在万年历支持区间内。 */
export function isSupportedCalendarYear(year: number): boolean {
  return (
    Number.isInteger(year) &&
    year >= CALENDAR_MIN_YEAR &&
    year <= CALENDAR_MAX_YEAR
  );
}

/**
 * 站点地图里收录的万年历年份。
 *
 * 万年历支持 1900–2100 共 201 个年份，全收会让 sitemap 变成 200 条
 * 重复度极高的条目——搜索引擎不会因此更重视站点，只会稀释重点。
 *
 * 收这五个：**区间两端**（1900、2100，回答「边界年份能不能查」）+
 * **当前年与未来两年**（真正有人访问的年份）。
 */
export function calendarSitemapYears(nowYear: number = new Date().getUTCFullYear()): number[] {
  return [
    CALENDAR_MIN_YEAR,
    nowYear,
    nowYear + 1,
    nowYear + 2,
    CALENDAR_MAX_YEAR,
  ];
}

/** 某天是周几（0 = 周日）。用 UTC 午夜，避免本地时区把日期挪走。 */
export function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** 某年某月的天数。 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * 把某月的日期序列摊平成格子数组。
 *
 * 开头补 `null` 表示当月 1 号之前的空格——这样 1 号落在正确的星期列上。
 * 结尾不补：月视图靠 CSS 网格自然收尾，补齐反而多出空行。
 */
export function buildMonthCells(days: CalendarDay[]): Array<CalendarDay | null> {
  if (days.length === 0) return [];
  const first = days[0]!;
  const leading = weekdayIndex(first.date);
  const cells: Array<CalendarDay | null> = Array.from({ length: leading }, () => null);
  for (const day of days) cells.push(day);
  return cells;
}

/** 月份加减，越界自动进位到上/下一年。 */
export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** 该月的第一天（ISO）。 */
export function monthStart(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

/** 万年历月视图路由（月份始终补零为两位，匹配 `/calendar/[year]/[month]`）。 */
export function monthPath(year: number, month: number): string {
  return `/calendar/${year}/${String(month).padStart(2, '0')}`;
}

/** 该月的最后一天（ISO）。 */
export function monthEnd(year: number, month: number): string {
  const last = daysInMonth(year, month);
  return `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

/** 中文年月，如「2026 年 10 月」。 */
export function monthLabel(year: number, month: number): string {
  return `${year} 年 ${month} 月`;
}
