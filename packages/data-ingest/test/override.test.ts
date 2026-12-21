import { describe, it, expect } from 'vitest';
import { applyOfficialOverrides } from '../src/index.js';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

/**
 * 公告给的是**放假安排**，不是法定节假日清单。
 *
 * 以 2026 国庆节为例：公告放 7 天（10/1–10/7），但按
 * 《全国年节及纪念日放假办法》只有 10/1–10/3 是法定节假日（3 倍工资），
 * 10/4–10/7 是连休出来的休息日（2 倍工资）。
 *
 * 把 7 天全当法定假日算，HR 工具会把加班费多算 4 天。
 */
describe('applyOfficialOverrides', () => {
  const NOTICE =
    '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。9月20日（周日）、10月10日（周六）上班。';

  it('法定节假日当天标记为 legal，倍数 3', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(NOTICE, 2026);
    const merged = applyOfficialOverrides(days, notice);

    for (const date of ['2026-10-01', '2026-10-02', '2026-10-03']) {
      const d = merged.find((x) => x.date === date);
      expect(d, date).toBeDefined();
      expect(d?.dayType).toBe('legal');
      expect(d?.payMultiplier).toBe(3);
      expect(d?.holidayName).toBe('国庆节');
      expect(d?.isLegalHoliday).toBe(true);
      expect(d?.source).toBe('official');
    }
  });

  it('放假区间内非法定当天的日子标记为休息日，倍数 2', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(NOTICE, 2026);
    const merged = applyOfficialOverrides(days, notice);

    for (const date of ['2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07']) {
      const d = merged.find((x) => x.date === date);
      expect(d, date).toBeDefined();
      expect(d?.dayType).toBe('rest');
      expect(d?.payMultiplier).toBe(2);
      expect(d?.isLegalHoliday).toBe(false);
      expect(d?.isObservedOff).toBe(true);
      expect(d?.holidayName).toBe('国庆节');
      expect(d?.source).toBe('official');
    }
  });

  it('调休补班日标记为工作日，倍数 1', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(NOTICE, 2026);
    const merged = applyOfficialOverrides(days, notice);

    for (const date of ['2026-09-20', '2026-10-10']) {
      const d = merged.find((x) => x.date === date);
      expect(d, date).toBeDefined();
      expect(d?.dayType).toBe('work');
      expect(d?.payMultiplier).toBe(1);
      expect(d?.isMakeupWork).toBe(true);
      expect(d?.holidayName).toBeNull();
      expect(d?.source).toBe('official');
    }
  });

  it('记录公告来源地址', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(NOTICE, 2026);
    const merged = applyOfficialOverrides(days, notice, 'https://www.gov.cn/example.htm');
    const d = merged.find((x) => x.date === '2026-10-01');
    expect(d?.sourceUrl).toBe('https://www.gov.cn/example.htm');
  });

  it('区间外的日子保持规则引擎的结果', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText(NOTICE, 2026);
    const merged = applyOfficialOverrides(days, notice);

    const before = merged.find((x) => x.date === '2026-09-30');
    expect(before).toBeDefined();
    expect(before?.source).toBe('computed');
    expect(before?.dayType).not.toBe('legal');

    const after = merged.find((x) => x.date === '2026-10-11');
    expect(after).toBeDefined();
    expect(after?.source).toBe('computed');
  });
});
