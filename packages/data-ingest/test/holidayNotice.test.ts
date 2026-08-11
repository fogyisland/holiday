import { describe, it, expect } from 'vitest';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

describe('parseNoticeText', () => {
  it('parses "X月X日至X月X日放假调休" sentence', () => {
    const text = '10月1日至7日放假调休，共7天。10月8日（星期六）、10月9日（星期日）上班。';
    const result = parseNoticeText(text, 2026);
    expect(result.holidays).toContainEqual({
      start: '2026-10-01',
      end: '2026-10-07',
      name: expect.stringContaining('国庆'),
    });
    expect(result.makeupWork).toContain('2026-10-08');
    expect(result.makeupWork).toContain('2026-10-09');
  });

  it('parses 春节 example', () => {
    const text = '2月15日至21日放假调休，共7天。2月13日（星期六）、2月14日（星期日）上班。';
    const result = parseNoticeText(text, 2026);
    expect(result.holidays.length).toBeGreaterThan(0);
  });

  it('returns empty for irrelevant text', () => {
    const text = '今日天气晴朗。';
    const result = parseNoticeText(text, 2026);
    expect(result.holidays).toHaveLength(0);
  });
});
