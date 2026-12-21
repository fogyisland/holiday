import type { Almanac, Day, PayInput, PayResult } from '@holiday/shared';
import { API_BASE_URL } from './apiBase';
import { UpstreamApiError } from './errors';

export { UpstreamApiError, UPSTREAM_ERROR_DIGEST } from './errors';

/**
 * 每个端点的 Next.js fetch 缓存时长（秒）。分两档，依据是"内容什么时候会变"：
 *
 * - `VOLATILE`（5 分钟）：响应内容依赖"今天是几号"。`/days/today` 和
 *   `/horoscope` 都是这类——它们在北京时间午夜会翻页。用 3600 的话，
 *   跨日后最长有一小时会把昨天的内容当成"今日"渲染出去，这是实打实的错误内容，
 *   不是无伤大雅的陈旧。5 分钟把这个窗口压到可接受范围，又不至于把缓存变成摆设。
 *
 * - `STABLE`（1 天）：响应由 URL 里的显式参数决定，与"今天"无关。
 *   `/almanac?date=` 对某个确定日期永远是同一份结果；`/days?year=` 只在
 *   国务院发新公告时才变。这类没有跨日翻页问题，缓存久一点纯赚。
 *
 * 注意：Next.js 取整条路由里**最小**的 revalidate 作为该路由的重新验证周期。
 * 所以把某个 fetch 调到 300，等于把用到它的页面也拉到 300——这是有意为之，
 * 相关页面的 `export const revalidate` 已同步。
 */
export const REVALIDATE = {
  VOLATILE: 300,
  STABLE: 86400,
} as const;

/**
 * GET 请求的统一入口。
 *
 * `revalidate` 是显式参数而不是藏在 `init.next` 里：之前的实现把
 * `next: { revalidate: 3600 }` 写在 `...init` 之后，调用方传进来的任何
 * `next` 选项都会被静默覆盖掉。做成具名参数后，缓存时长在每个调用点都一目了然，
 * 也不可能被悄悄吃掉。
 *
 * 取数失败一律抛 `UpstreamApiError`（见 `lib/errors.ts`）：页面据此渲染
 * 「服务暂时不可用」，而不是把故障伪装成 404。
 */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  revalidate: number = REVALIDATE.STABLE,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      next: { revalidate },
    });
  } catch (cause) {
    // 网络层失败：连不上、超时、DNS 解析不了。
    throw new UpstreamApiError(`无法连接上游 API（${path}）`, null, { cause });
  }
  if (!res.ok) {
    throw new UpstreamApiError(`上游 API 返回 ${res.status}（${path}）`, res.status);
  }
  return res.json() as Promise<T>;
}

export interface TodayResponse {
  data: Day & {
    weekday: string;
    nextHoliday: { date: string; name: string; daysUntil: number } | null;
  };
  meta: { source: 'official' | 'computed' | 'manual'; generatedAt: string };
}

/** "今天"随日期翻页 —— 走 VOLATILE 档。 */
export function fetchToday(): Promise<TodayResponse> {
  return apiFetch<TodayResponse>('/api/v1/days/today', undefined, REVALIDATE.VOLATILE);
}

/** 年度节假日表，只在国务院发文时变 —— 走 STABLE 档。 */
export function fetchDays(year: number): Promise<{ data: Day[]; meta: { source: string; generatedAt: string } }> {
  return apiFetch(`/api/v1/days?year=${year}`, undefined, REVALIDATE.STABLE);
}

/** 某个确定日期的黄历是定值 —— 走 STABLE 档。 */
export function fetchAlmanac(date: string): Promise<{ data: Almanac[]; meta: { source: string; generatedAt: string } }> {
  return apiFetch(`/api/v1/almanac?date=${date}`, undefined, REVALIDATE.STABLE);
}

/**
 * API 返回的"星座"形状：对齐 `apps/api/src/schemas/horoscope.ts`，不是 `packages/shared`
 * 里那个老 schema（老 schema 把分数平铺，没有 `scores`/`text` 嵌套）。
 * 这里重新声明以保证字段集合精确——同时把 nullable 字段区分清楚，避免调用方混用。
 */
export interface HoroscopeResponseItem {
  date: string;
  sign: string;
  nameZh: string;
  dateFrom: string;
  dateTo: string;
  element: string;
  scores: {
    overall: number;
    love: number;
    career: number;
    wealth: number;
    health: number;
  };
  text: {
    overall: string | null;
    love: string | null;
    career: string | null;
    wealth: string | null;
    health: string | null;
  };
  luckyColor: string | null;
  luckyNumber: number | null;
}

export interface HoroscopeResponse {
  data: HoroscopeResponseItem[];
  meta: { source: string; generatedAt: string };
}

/** 星座运势按"今日"翻页 —— 走 VOLATILE 档。 */
export function fetchHoroscope(date: string, sign?: string): Promise<HoroscopeResponse> {
  const qs = new URLSearchParams({ date });
  if (sign) qs.set('sign', sign);
  return apiFetch<HoroscopeResponse>(
    `/api/v1/horoscope?${qs.toString()}`,
    undefined,
    REVALIDATE.VOLATILE,
  );
}

export interface PayResponse {
  data: PayResult;
  meta: { source: 'computed'; generatedAt: string };
}

/**
 * 薪酬计算。与 fetchToday/fetchAlmanac/fetchHoroscope 不同：POST + no-store，
 * 用直接 fetch 走；不复用 apiFetch（POST 与 GET 缓存语义不同）。
 * 失败时抛出带 message 的 Error——错误结构 `{ error: { message } }` 由 API 给出，
 * 其他情况 fallback 到 "计算失败，请稍后重试"。
 */
export async function fetchPay(input: PayInput): Promise<PayResponse> {
  // 浏览器端调用走站点同源 `/api/v1/*`（Next 的 Route Handler 转发到 Fastify）：
  // API_BASE_URL 是构建期注入的本机地址，在浏览器里请求它会把远程用户的请求
  // 打到用户自己的 127.0.0.1:3856。服务端（Node）不支持相对 URL，则直连 API 基址。
  const url =
    typeof window === 'undefined'
      ? `${API_BASE_URL}/api/v1/pay/calculate`
      : '/api/v1/pay/calculate';
  const res = await fetch(url, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    let msg = '计算失败，请稍后重试';
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body.error?.message) msg = body.error.message;
    } catch {
      // body 不是 JSON 时保持 fallback
    }
    throw new Error(msg);
  }
  return res.json() as Promise<PayResponse>;
}

/* ------------------------------------------------------------------ *
 * 万年历
 * ------------------------------------------------------------------ */

/** 万年历里的农历信息。字段与 API 的 `/calendar` 响应一一对应。 */
export interface LunarInfo {
  date: string;
  lunarYear: number;
  lunarMonth: number;
  lunarDay: number;
  isLeapMonth: boolean;
  monthZh: string;
  dayZh: string;
  shengXiao: string;
  ganzhiYear: string;
  ganzhiMonth: string;
  ganzhiDay: string;
  festivals: string[];
  otherFestivals: string[];
}

/** 万年历单日。 */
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
  source: string;
  fromDatabase: boolean;
  lunar: LunarInfo;
  solarTerm: string | null;
  festivals: string[];
  otherFestivals: string[];
}

/** 单日黄历详情（`/calendar/day` 返回的 `almanac` 部分）。 */
export interface AlmanacDetail {
  date: string;
  yi: string[];
  ji: string[];
  jiShen: string[];
  xiongSha: string[];
  chong: string;
  sha: string;
  xiu: string;
  xiShen: string;
  fuShen: string;
  caiShen: string;
  pengZuGan: string;
  pengZuZhi: string;
  naYin: string;
  zhiXing: string;
  tianShen: string;
  tianShenType: string;
  tianShenLuck: string;
  festivals: string[];
  otherFestivals: string[];
}

export interface CalendarResponse {
  data: {
    year: number;
    month: number | null;
    days: CalendarDay[];
    solarTerms: Array<{ date: string; name: string }>;
    fromDatabase: boolean;
  };
  meta: { source: string; generatedAt: string };
}

export interface CalendarDayDetailResponse {
  data: { date: string; day: CalendarDay; almanac: AlmanacDetail };
  meta: { source: string; generatedAt: string };
}

/**
 * 万年历视图。
 *
 * 指定 `month` 取月视图，不指定取整年。年份是确定值，缓存走 STABLE 档。
 */
export function fetchCalendar(year: number, month?: number): Promise<CalendarResponse> {
  const qs = new URLSearchParams({ year: String(year) });
  if (month !== undefined) qs.set('month', String(month));
  return apiFetch<CalendarResponse>(
    `/api/v1/calendar?${qs.toString()}`,
    undefined,
    REVALIDATE.STABLE,
  );
}

/** 万年历单日详情（含完整黄历）。 */
export function fetchCalendarDay(date: string): Promise<CalendarDayDetailResponse> {
  return apiFetch<CalendarDayDetailResponse>(
    `/api/v1/calendar/day?date=${date}`,
    undefined,
    REVALIDATE.STABLE,
  );
}

/** 某年的 24 个节气。 */
export function fetchSolarTerms(year: number): Promise<{
  data: Array<{ date: string; name: string }>;
  meta: { source: string; generatedAt: string };
}> {
  return apiFetch(`/api/v1/solar-terms?year=${year}`, undefined, REVALIDATE.STABLE);
}

/** 某年的法定假期区段。 */
export interface HolidayRange {
  name: string;
  start: string;
  end: string;
  days: number;
  hasMakeupWork: boolean;
}

export function fetchHolidayRanges(year: number): Promise<{
  data: {
    year: number;
    holidays: HolidayRange[];
    makeupWorkDays: string[];
    fromDatabase: boolean;
  };
  meta: { source: string; generatedAt: string };
}> {
  return apiFetch(`/api/v1/holidays?year=${year}`, undefined, REVALIDATE.STABLE);
}
