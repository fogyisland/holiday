import * as cheerio from 'cheerio';
import { parseNoticeText, type ParsedNotice } from './holidayNotice.js';

/**
 * Convert an HTML notice page into a ParsedNotice by stripping all table
 * markup to text and delegating to parseNoticeText. Real gov.cn notices use
 * a single big <table> with holiday + makeup-work rows, so .text() on the
 * table preserves the order of cells in reading order.
 */
export function parseHolidayTable(html: string, year: number): ParsedNotice {
  const $ = cheerio.load(html);
  const text = $('table').text();
  return parseNoticeText(text, year);
}
