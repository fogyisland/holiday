import { describe, it, expect } from 'vitest';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

describe('integration: 2025 国庆节 公告', () => {
  it('parses real notice text', () => {
    const text = '国务院办公厅关于2025年国庆节、中秋节放假调休的通知。10月1日至8日放假调休，共8天。9月28日（星期日）、10月11日（星期六）上班。';
    const result = parseNoticeText(text, 2025);
    expect(result.holidays[0]?.start).toBe('2025-10-01');
    expect(result.holidays[0]?.end).toBe('2025-10-08');
    expect(result.makeupWork).toContain('2025-09-28');
    expect(result.makeupWork).toContain('2025-10-11');
  });
});
