import type { Almanac, Day, PayInput, PayResult } from '@holiday/shared';

const API_BASE = process.env.API_BASE_URL ?? 'http://localhost:4000';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    next: { revalidate: 3600 },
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

export function fetchToday(): Promise<TodayResponse> {
  return apiFetch<TodayResponse>('/api/v1/days/today');
}

export function fetchDays(year: number): Promise<{ data: Day[]; meta: { source: string; generatedAt: string } }> {
  return apiFetch(`/api/v1/days?year=${year}`);
}

export function fetchAlmanac(date: string): Promise<{ data: Almanac[]; meta: { source: string; generatedAt: string } }> {
  return apiFetch(`/api/v1/almanac?date=${date}`);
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

export function fetchHoroscope(date: string, sign?: string): Promise<HoroscopeResponse> {
  const qs = new URLSearchParams({ date });
  if (sign) qs.set('sign', sign);
  return apiFetch<HoroscopeResponse>(`/api/v1/horoscope?${qs.toString()}`);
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
