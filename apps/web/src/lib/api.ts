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
