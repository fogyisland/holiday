import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { REVALIDATE, fetchToday, fetchDays, fetchAlmanac, fetchHoroscope } from '../src/lib/api';

/**
 * 这些测试只关心传给 `fetch` 的 Next.js 缓存选项，不关心响应内容。
 * 真正的缓存行为要跑起 prod server 才能观察——这里锁住的是"意图"：
 * 哪些端点被标成随日期翻页（VOLATILE），哪些是按参数定值（STABLE）。
 */

type FetchCall = [string, RequestInit & { next?: { revalidate?: number } }];

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: [], meta: {} }),
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function lastCall(): FetchCall {
  return fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as FetchCall;
}

describe('REVALIDATE tiers', () => {
  it('keeps the volatile tier well under a day so cross-midnight staleness is bounded', () => {
    expect(REVALIDATE.VOLATILE).toBe(300);
    expect(REVALIDATE.VOLATILE).toBeLessThan(REVALIDATE.STABLE);
  });

  it('caches stable content for a day', () => {
    expect(REVALIDATE.STABLE).toBe(86400);
  });
});

describe('per-endpoint cache tuning', () => {
  it('fetchToday is volatile — "today" rolls over at midnight', async () => {
    await fetchToday();
    const [url, init] = lastCall();
    expect(url).toContain('/api/v1/days/today');
    expect(init.next?.revalidate).toBe(REVALIDATE.VOLATILE);
  });

  it('fetchHoroscope is volatile — "today\'s fortune" rolls over at midnight', async () => {
    await fetchHoroscope('2026-08-11', 'capricorn');
    const [url, init] = lastCall();
    expect(url).toContain('/api/v1/horoscope');
    expect(init.next?.revalidate).toBe(REVALIDATE.VOLATILE);
  });

  it('fetchDays is stable — a year\'s holidays only change on a new gov notice', async () => {
    await fetchDays(2026);
    const [url, init] = lastCall();
    expect(url).toContain('/api/v1/days?year=2026');
    expect(init.next?.revalidate).toBe(REVALIDATE.STABLE);
  });

  it('fetchAlmanac is stable — a given date always yields the same almanac', async () => {
    await fetchAlmanac('2026-08-11');
    const [url, init] = lastCall();
    expect(url).toContain('/api/v1/almanac?date=2026-08-11');
    expect(init.next?.revalidate).toBe(REVALIDATE.STABLE);
  });
});

describe('apiFetch cache-option handling', () => {
  it('always attaches a next.revalidate rather than leaving it to the default', async () => {
    await fetchDays(2027);
    const [, init] = lastCall();
    expect(init.next).toBeDefined();
    expect(typeof init.next?.revalidate).toBe('number');
  });

  it('throws on a non-ok response so callers can .catch() into a fallback', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
    await expect(fetchDays(2026)).rejects.toThrow(/503/);
  });
});
