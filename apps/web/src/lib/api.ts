import type { Almanac, Day, PayInput, PayResult } from '@holiday/shared';

const API_BASE = process.env.API_BASE_URL ?? 'http://localhost:4000';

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
 */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  revalidate: number = REVALIDATE.STABLE,
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`API ${res.status} ${path}`);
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
  const res = await fetch(`${API_BASE}/api/v1/pay/calculate`, {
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
