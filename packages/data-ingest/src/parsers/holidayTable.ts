import * as cheerio from 'cheerio';
import { parseNoticeText, type ParsedNotice } from './holidayNotice.js';
/**
 * 把 HTML 公告页解析成 ParsedNotice。
 *
 * gov.cn 的政策页把正文放在 `<table>` 里，`.text()` 会按阅读顺序保留单元格文字，
 * 这正是句式解析需要的。
 *
 * 两个细节：
 * - 页面上**同一段正文可能出现两次**（桌面版 + 移动版容器），所以解析结果
 *   必须去重，否则一条假期会被收两遍；
 * - 极少数页面正文不在 table 里，此时退回 body 文本再试一次。
 */
export function parseHolidayTable(html: string, year: number): ParsedNotice {
  const $ = cheerio.load(html);

  const fromTable = parseNoticeText($('table').text(), year);
  if (fromTable.holidays.length > 0) return fromTable;

  const fromBody = parseNoticeText($('body').text(), year);
  return fromBody;
}
