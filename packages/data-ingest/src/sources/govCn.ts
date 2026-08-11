import { parseHolidayTable } from '../parsers/holidayTable.js';
import type { ParsedNotice } from '../parsers/holidayNotice.js';

const UA = 'HolidaySite/1.0 (+https://github.com/holiday-site)';
const BASE_URL = 'https://www.gov.cn';

export interface FetchOptions {
  retries?: number;
  delayMs?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Fetch a URL with bounded retries and exponential backoff. Returns the raw
 * HTML body. A 304 (Not Modified) is treated as an empty body so the caller
 * can short-circuit using a cached parse result.
 */
export async function fetchGovCnNotice(url: string, opts: FetchOptions = {}): Promise<string> {
  const retries = opts.retries ?? 3;
  const delayMs = opts.delayMs ?? 3000;
  let lastErr: Error | null = null;

  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 304) {
        return '';
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      lastErr = e as Error;
      await sleep(delayMs * 2 ** i);
    }
  }
  throw lastErr ?? new Error('fetch failed');
}

/**
 * Try to fetch and parse the year-N notice. Returns null when no slug is
 * known yet (see guessNoticeSlug) or when the network call fails — the
 * caller should fall back to the rules engine in that case.
 */
export async function fetchAndParseYear(year: number): Promise<ParsedNotice | null> {
  const slug = guessNoticeSlug(year);
  if (!slug) return null;
  const url = `${BASE_URL}/zhengce/content/${slug}`;
  try {
    const html = await fetchGovCnNotice(url);
    if (!html) return null;
    return parseHolidayTable(html, year);
  } catch (e) {
    console.warn(`[govCn] Failed to fetch ${year}:`, (e as Error).message);
    return null;
  }
}

function guessNoticeSlug(year: number): string | null {
  // 国务院办公厅通常 12 月发布次年通知
  // 实际 URL 路径需根据站点导航爬取；此处留作 runtime 解析
  // 返回示例：2025-12/1234567/content_xxx.htm
  return null; // 占位：实际仓库中可接入 discoverIndex
}
