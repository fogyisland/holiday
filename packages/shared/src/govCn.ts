import { parseNoticeHtml, type ParsedNotice } from './notice.js';

/**
 * 国务院官网（中国政府网）的公告检索与抓取。
 *
 * 放在 `shared` 是因为**采集 CLI 与 API 的「假日刷新」都要走同一条路**：
 * 同一套检索逻辑、同一套解析、同一份"可信来源"。
 *
 * ## 为什么用检索接口而不是拼 URL
 *
 * 公告详情页的路径形如
 * `/zhengce/zhengceku/202511/content_7047091.htm`，
 * 其中 `202511` 是发布月份、`7047091` 是 CMS 自增 ID，**无法从年份推算**。
 * 唯一稳定的入口是标题：
 *
 * ```
 * GET https://sousuo.www.gov.cn/search-gov/data
 *     ?t=zhengcelibrary_gw&q=2026年部分节假日安排&searchfield=title
 * ```
 *
 * 公开、无需 key。
 */

const UA = 'HolidaySite/1.0 (+https://github.com/holiday-site)';
const BASE_URL = 'https://www.gov.cn';
/** 中国政府网站内检索接口（公开、无需 key）。 */
export const SEARCH_API = 'https://sousuo.www.gov.cn/search-gov/data';

export interface FetchOptions {
  retries?: number;
  delayMs?: number;
}

/** 检索到的公告元信息。 */
export interface DiscoveredNotice {
  /** 公告详情页地址。 */
  url: string;
  /** 公告标题（已去 HTML 标签）。 */
  title: string;
  /** 发文字号，如「国办发明电〔2025〕7号」。 */
  docNumber: string | null;
  /** 发布日期，如「2025-11-04」。 */
  publishedAt: string | null;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 带重试与指数退避的抓取。304 视为空正文（调用方按"没变化"处理）。 */
export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  const retries = opts.retries ?? 3;
  const delayMs = opts.delayMs ?? 3000;
  let lastErr: Error | null = null;

  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 304) return '';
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
 * 检索某年的节假日安排公告。
 *
 * 返回 null 表示检索不到——可能通知还没发布（通常在上一年 11 月底发布），
 * 也可能是网络不通。调用方应退回规则引擎。
 */
export async function discoverNotice(
  year: number,
  opts: FetchOptions = {},
): Promise<DiscoveredNotice | null> {
  const query = new URLSearchParams({
    t: 'zhengcelibrary_gw',
    q: `${year}年部分节假日安排`,
    timetype: 'timeqb',
    sort: 'pubtime',
    sortType: '1',
    searchfield: 'title',
    p: '1',
    n: '10',
  });
  const url = `${SEARCH_API}?${query.toString()}`;

  let body: string;
  try {
    body = await fetchText(url, { ...opts, retries: opts.retries ?? 2, delayMs: opts.delayMs ?? 1000 });
  } catch (e) {
    console.warn(`[govCn] 检索失败 ${year}:`, (e as Error).message);
    return null;
  }
  if (!body) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    console.warn(`[govCn] 检索结果不是 JSON（${year}）`);
    return null;
  }

  for (const item of readSearchItems(payload)) {
    const title = stripTags(String(item.title ?? ''));
    if (!title.includes(`${year}年部分节假日安排`)) continue;
    const link = String(item.url ?? '');
    if (!link.startsWith('http')) continue;
    return {
      url: link,
      title,
      docNumber: item.wenhao ? String(item.wenhao) : null,
      publishedAt: item.pubtimeStr ? String(item.pubtimeStr) : null,
    };
  }
  return null;
}

/** 读取检索结果条目——响应结构在检索接口改版时变过，做成容错的。 */
function readSearchItems(payload: unknown): Array<Record<string, unknown>> {
  const root = payload as {
    searchVO?: { listVO?: unknown };
    data?: unknown;
    result?: unknown;
  };
  for (const candidate of [root?.searchVO?.listVO, root?.data, root?.result]) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      return candidate as Array<Record<string, unknown>>;
    }
  }
  return [];
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '');
}

/**
 * 取某年的公告并解析。
 *
 * 解析结果会做一次**自检**：至少要解析出 3 段假期，且区段必须落在该年内。
 * 校验不过就返回 null（当作没有公告），让调用方退回规则引擎——
 * 与其写进库一份半截的官方数据，不如先用推算值、标注 computed。
 */
export async function fetchAndParseYear(
  year: number,
  opts: FetchOptions = {},
): Promise<{ notice: ParsedNotice; sourceUrl: string; title: string } | null> {
  const discovered = await discoverNotice(year, opts);
  if (!discovered) return null;

  const html = await fetchText(discovered.url, opts);
  if (!html) return null;

  const notice = parseNoticeHtml(html, year);
  if (!isPlausibleNotice(notice, year)) {
    console.warn(`[govCn] ${year} 年的公告解析结果不可信，放弃`);
    return null;
  }
  return { notice, sourceUrl: discovered.url, title: discovered.title };
}

/** 解析结果是否像一份真正的节假日安排通知。 */
export function isPlausibleNotice(notice: ParsedNotice, year: number): boolean {
  if (notice.holidays.length < 3) return false;
  return notice.holidays.every((holiday) => {
    if (!holiday.start.startsWith(`${year}-`) || !holiday.end.startsWith(`${year}-`)) return false;
    return holiday.start <= holiday.end;
  });
}
