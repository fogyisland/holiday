import type { Almanac, Day } from '@holiday/shared';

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
