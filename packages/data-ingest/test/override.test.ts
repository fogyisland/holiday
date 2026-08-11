import { describe, it, expect } from 'vitest';
import { applyOfficialOverrides } from '../src/index.js';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

describe('applyOfficialOverrides', () => {
  it('marks notice-specified holidays as legal and makeup workdays as work', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(
      '10月1日至7日放假调休，共7天。10月8日（星期六）、10月9日（星期日）上班。',
      2026,
    );

    const merged = applyOfficialOverrides(days, notice);

    // Holiday range 2026-10-01 .. 2026-10-07 => legal, multiplier=3, name='国庆节'
    for (const date of [
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
    ]) {
      const d = merged.find((x) => x.date === date);
      expect(d,).toBeDefined();
      expect(d?.dayType).toBe('legal');
      expect(d?.payMultiplier).toBe(3);
      expect(d?.holidayName).toBe('国庆节');
      expect(d?.isLegalHoliday).toBe(true);
      expect(d?.source).toBe('official');
    }

    // Makeup work 2026-10-08 and 2026-10-09 => work, multiplier=1, isMakeupWork=true
    for (const date of ['2026-10-08', '2026-10-09']) {
      const d = merged.find((x) => x.date === date);
      expect(d,).toBeDefined();
      expect(d?.dayType).toBe('work');
      expect(d?.payMultiplier).toBe(1);
      expect(d?.isMakeupWork).toBe(true);
      expect(d?.source).toBe('official');
    }
  });

  it('leaves days outside the override range unchanged', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(
      '10月1日至7日放假调休，共7天。10月8日（星期六）、10月9日（星期日）上班。',
      2026,
    );

    const merged = applyOfficialOverrides(days, notice);

    // 2026-09-30 is before the override window: should be untouched.
    const before = merged.find((x) => x.date === '2026-09-30');
    expect(before).toBeDefined();
    expect(before?.source).toBe('computed');
    expect(before?.dayType).not.toBe('legal');

    // 2026-10-10 is after the override window: should be untouched.
    const after = merged.find((x) => x.date === '2026-10-10');
    expect(after,).toBeDefined();
    expect(after?.source).toBe('computed');
  });
});