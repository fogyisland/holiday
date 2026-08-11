import { describe, it, expect } from 'vitest';
import { parseHolidayTable } from '../src/parsers/holidayTable.js';

describe('parseHolidayTable', () => {
  it('extracts rows from HTML table', () => {
    const html = `
      <table>
        <tr><td>10月1日至7日</td><td>放假调休</td><td>共7天</td></tr>
        <tr><td>10月8日（星期六）</td><td>上班</td><td>—</td></tr>
      </table>
    `;
    const result = parseHolidayTable(html, 2026);
    expect(result.holidays.length).toBeGreaterThan(0);
    expect(result.makeupWork).toContain('2026-10-08');
  });
});
