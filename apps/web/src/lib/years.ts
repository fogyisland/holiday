import { todayInShanghai } from './date';

/**
 * `/holidays` 相关的年份工具。
 *
 * 年份**从当前年份派生**，不写死常量：写死的年份过了年就失效——
 * 索引页上再也找不到用户要看的那一年，用户只能手敲 URL。
 */

/**
 * Years accepted by the `/holidays/[year]` route. Wider than the years the
 * index page links to: anything in range renders on demand, and a year the
 * API has no data for falls through to notFound() rather than being rejected
 * up front.
 */
export const MIN_YEAR = 1950;
export const MAX_YEAR = 2100;

export function isSupportedYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

/**
 * 当前年份（北京时间口径）。
 *
 * 用北京时间而不是服务器本地时区：站点面向中国用户，跨年那几小时里
 * 「今年是几几年」必须和用户看到的一致——与 `lib/date.ts` 的
 * `todayInShanghai()` 同一口径。
 */
export function currentYear(): number {
  return Number(todayInShanghai().slice(0, 4));
}

/**
 * 索引页与 sitemap 收录的年份：**去年 / 今年 / 明年**。
 *
 * 这三个年份是「用户现在最可能要看」的三个：今年的放假安排正在生效，
 * 去年用于查旧账，明年的安排一般已经公布。
 *
 * 传 `nowYear` 是为了让测试能注入固定值；结果按 `MIN_YEAR`/`MAX_YEAR` 过滤——
 * 超出范围的年份 `/holidays/[year]` 会 404，列出来等于给爬虫送 404。
 */
export function holidayYears(nowYear: number = currentYear()): number[] {
  return [nowYear - 1, nowYear, nowYear + 1].filter((year) => isSupportedYear(year));
}

/**
 * 与 {@link holidayYears} 同源的常量，供 sitemap 这类「求值一次就够」的地方使用。
 *
 * 注意：常量在**模块加载时**就被冻结了。长期运行、一年不重启的服务进程
 * 会一直拿着旧年份，所以页面渲染请直接调用 {@link holidayYears}，
 * 让年份在渲染那一刻现算。
 */
export const STATIC_YEARS: readonly number[] = holidayYears();
