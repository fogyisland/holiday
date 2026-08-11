/**
 * 共享格式化器。
 *
 * `Intl.*` 构造函数并不便宜（每次 `new` 都要解析 locale 数据），而组件里
 * `CNY.format()` 是在表格每一行调用的。把实例提到模块作用域，整个进程只构造一次。
 *
 * 这里同时消掉了 Task 24 遗留的重复声明：`CNY` 曾在
 * `components/calculator/ResultCard.tsx` 和 `ResultTable.tsx` 各写一份，
 * 两份漂移的话金额在卡片和明细表里会长得不一样。
 */

/** 人民币金额：`¥1,234.50`。 */
export const CNY: Intl.NumberFormat = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
});

/** 中文长日期：`2026年8月11日`。时区固定 Asia/Shanghai，与 `lib/date.ts` 的"今天"一致。 */
export const DATE_SHORT: Intl.DateTimeFormat = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'long',
  timeZone: 'Asia/Shanghai',
});

/**
 * ISO 风格的日期时间：`2026-08-11 11:04`。
 * 用 `sv-SE` 而不是 `zh-CN`——瑞典语 locale 的数字日期本身就是 ISO 8601 排列，
 * 省去手工拼接 padStart 的样板代码。仍然显示北京时间。
 */
export const DATETIME_ISO: Intl.DateTimeFormat = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Shanghai',
});

/** 非有限数字的占位符。`Intl` 自己会输出 `¥NaN` / `¥∞`，那不是能给用户看的东西。 */
const PLACEHOLDER = '—';

/**
 * 金额格式化，带非有限值兜底。
 * `formatCny(0)` → `¥0.00`；`formatCny(NaN)` → `—`。
 */
export function formatCny(value: number): string {
  if (!Number.isFinite(value)) return PLACEHOLDER;
  return CNY.format(value);
}

const PERCENT: Intl.NumberFormat = new Intl.NumberFormat('zh-CN', {
  style: 'percent',
  maximumFractionDigits: 2,
});

/**
 * 比例格式化：入参是 0–1 的小数，不是已经乘过 100 的数。
 * `formatPercent(0.75)` → `75%`；`formatPercent(NaN)` → `—`。
 */
export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return PLACEHOLDER;
  return PERCENT.format(value);
}
