import type { Day } from './types.js';
import { isWeekend, dateRange } from './date.js';
import { lunarToSolar, getSolarTermDate, getChuxiDateForSolarYear } from './lunar.js';
import type { ParsedNotice } from './notice.js';

/**
 * 法定节假日规则引擎。
 *
 * 用途有三处：
 *
 * 1. **数据采集**：`packages/data-ingest` 用它生成某一年的 365/366 天，
 *    再用国务院公告（`source: 'official'`）覆盖规则引擎的结果。
 * 2. **万年历兜底**：数据库里没有的年份（未采集），API 用它按需算出
 *    「哪些天是法定节假日」，标记为 `source: 'computed'`。
 * 3. **区分法定假日与放假窗口**：公告给的是「放假区间」（如春节 9 天），
 *    但《劳动法》第 44 条里的 3 倍工资只对应**法定节假日当天**
 *    （春节是正月初一至初三，共 3 天）。两者必须分开算，否则加班费会多算。
 *
 * 所以它必须放在 `shared` 而不是 `data-ingest`——后者是带 IO 的 CLI 包，
 * API 不该依赖它。
 *
 * ## 法定节假日的口径
 *
 * 依《全国年节及纪念日放假办法》。**该办法在 2024 年修订（国务院令第 795 号），
 * 自 2025 年 1 月 1 日起施行，法定假日从 11 天增加至 13 天**：
 * 春节新增**农历除夕**（3 天 → 4 天），劳动节新增 **5 月 2 日**（1 天 → 2 天）。
 *
 * 因此规则必须**按年份分界**，不能用单一口径：
 *
 * | 节日 | 2024 年及以前（2013 版） | 2025 年起（2024 修订版） | 天数 |
 * |------|------------------------|------------------------|------|
 * | 元旦 | 1 月 1 日 | 1 月 1 日 | 1 |
 * | 春节 | 正月初一、初二、初三 | **除夕**、初一、初二、初三 | 3 → **4** |
 * | 清明节 | 清明节气当天 | 清明节气当天 | 1 |
 * | 劳动节 | 5 月 1 日 | 5 月 1 日、**5 月 2 日** | 1 → **2** |
 * | 端午节 | 农历五月初五 | 农历五月初五 | 1 |
 * | 中秋节 | 农历八月十五 | 农历八月十五 | 1 |
 * | 国庆节 | 10 月 1、2、3 日 | 10 月 1、2、3 日 | 3 |
 *
 * 合计：2024 年及以前 **11 天**，2025 年起 **13 天**。
 *
 * 口径不能笼统的原因很实际：《劳动法》第 44 条的 3 倍工资只对应
 * **法定节假日当天**，多算或少算都是真金白银的错——除夕错算成 2 倍会少付，
 * 把 2024 年按新口径算成 13 天则会把不属于法定假日的日子抬到 3 倍。
 * 历史年份的数据仍要按**当年法规**重算，所以这里保留两套口径而不是直接改掉旧的。
 *
 * **国务院公告里的放假天数不等于法定节假日天数**：
 * 2026 年春节公告放 9 天，其中只有除夕至初三是法定节假日，
 * 其余是「休息日」（加班按 2 倍算）。
 *
 * ## 与公告的差异
 *
 * - 公告给出**调休补班日**（如 2026-10-10 星期六上班），规则引擎无从得知，
 *   因此 `isMakeupWork` 恒为 `false`；
 * - 公告给出**放假区间的完整范围**（如春节 2 月 15 日至 23 日），
 *   规则引擎只标法定节假日当天，其余按普通周末/工作日处理。
 *
 * 也就是说：规则引擎产出的是「法定节假日」，公告产出的是「放假安排」。
 * 两者叠加才是完整的日历。
 */

/**
 * 2024 年修订版的施行年份：自 2025-01-01 起法定节假日为 13 天。
 * 命名为常量是为了让测试与调用方能直接引用口径分界。
 */
export const REVISED_RULES_FIRST_YEAR = 2025;

/** 某年的法定节假日天数（法规口径）。 */
export function statutoryHolidayCount(year: number): 11 | 13 {
  return year >= REVISED_RULES_FIRST_YEAR ? 13 : 11;
}

/**
 * 某年的法定节假日：日期 → 节日名。
 *
 * 按年份选择法规口径：2024 年及以前适用 2013 年修订版（11 天），
 * 2025 年起适用 2024 年修订版（13 天，新增除夕与 5 月 2 日）。
 */
export function generateStatutoryHolidays(year: number): Map<string, string> {
  // 清明是**节气**，落在 4 月 4 日或 5 日。取节气当天的公历日期，
  // 而不是农历四月初五——后者在 2026 年会给出 5 月 21 日这种完全错误的答案。
  const qingming = getSolarTermDate(year, '清明');
  const revised = year >= REVISED_RULES_FIRST_YEAR;

  const entries: Array<[string, string]> = [
    [`${year}-01-01`, '元旦'],
    // 2024 年修订版把农历除夕纳入法定节假日，所以下面多算一天。
    // 除夕是「上一农历年」腊月的最后一天，不能用 lunarToSolar(year, 12, ...)。
    ...(revised ? [[getChuxiDateForSolarYear(year), '春节'] as [string, string]] : []),
    [lunarToSolar(year, 1, 1), '春节'],
    [lunarToSolar(year, 1, 2), '春节'],
    [lunarToSolar(year, 1, 3), '春节'],
    [`${year}-05-01`, '劳动节'],
    ...(revised ? [[`${year}-05-02`, '劳动节'] as [string, string]] : []),
    [lunarToSolar(year, 5, 5), '端午节'],
    [lunarToSolar(year, 8, 15), '中秋节'],
    [`${year}-10-01`, '国庆节'],
    [`${year}-10-02`, '国庆节'],
    [`${year}-10-03`, '国庆节'],
  ];
  if (qingming) entries.push([qingming, '清明节']);

  return new Map(entries);
}

/**
 * 把官方公告叠加到规则引擎生成的日序列上。
 *
 * 公告给的是**放假安排**，不是法定节假日清单：
 * - 放假区间内的**法定节假日当天** → `legal`，倍数 3，`isLegalHoliday = true`；
 * - 放假区间内的**其余日子**（连休出来的休息日）→ `rest`，倍数 2，
 *   `isObservedOff = true`，保留节日名以便日历上显示「国庆节」；
 * - 公告点名的**补班日** → `work`，倍数 1，`isMakeupWork = true`。
 *
 * 法定节假日当天的判定来自 `generateStatutoryHolidays()`——
 * 《全国年节及纪念日放假办法》按年份给出的法定假日清单（11 或 13 天），与公告的放假天数无关。
 * 混为一谈会让加班费算错：2026 年春节放 9 天，其中只有 4 天是法定节假日。
 *
 * 区间外的日子保留规则引擎的结果（普通周末/工作日）。
 */
export function applyOfficialOverrides(
  days: Day[],
  notice: ParsedNotice,
  sourceUrl: string | null = null,
): Day[] {
  const map = new Map(days.map((d) => [d.date, d] as const));
  const overrideSource: 'official' = 'official';
  const year = days[0]?.year ?? new Date().getFullYear();
  const statutory = generateStatutoryHolidays(year);

  for (const holiday of notice.holidays) {
    const dates = dateRange(holiday.start, holiday.end);
    for (const date of dates) {
      const existing = map.get(date);
      if (!existing) continue;

      if (statutory.has(date)) {
        map.set(date, {
          ...existing,
          dayType: 'legal',
          holidayName: holiday.name,
          isLegalHoliday: true,
          isObservedOff: false,
          payMultiplier: 3,
          source: overrideSource,
          sourceUrl,
          notes: '国务院公告',
        });
        continue;
      }

      // 放假区间内但不是法定节假日当天 → 连休的休息日（2 倍工资）。
      map.set(date, {
        ...existing,
        dayType: 'rest',
        holidayName: holiday.name,
        isLegalHoliday: false,
        isObservedOff: true,
        payMultiplier: 2,
        source: overrideSource,
        sourceUrl,
        notes: '国务院公告·放假',
      });
    }
  }

  for (const date of notice.makeupWork) {
    const existing = map.get(date);
    if (existing) {
      const owner = notice.makeupHoliday?.[date];
      map.set(date, {
        ...existing,
        dayType: 'work',
        holidayName: null,
        isLegalHoliday: false,
        isObservedOff: false,
        isMakeupWork: true,
        payMultiplier: 1,
        source: overrideSource,
        sourceUrl,
        notes: owner ? `国务院公告·调休补班（${owner}）` : '国务院公告·调休补班',
      });
    }
  }

  return Array.from(map.values());
}

/**
 * 生成某公历年的全部 Day 条目（365 或 366 条），全部 `source: 'computed'`。
 *
 * - 法定节假日 → `dayType: 'legal'`，薪酬倍数 3；
 * - 普通周末 → `dayType: 'rest'`，倍数 2；
 * - 其余 → `dayType: 'work'`，倍数 1。
 *
 * 日期迭代用 UTC 午夜（`Date.UTC`）而不是本地时间：`+08:00` 形式会让
 * 第一天偏移到上一年 12 月 31 日。
 */
export function generateDaysForYear(year: number): Day[] {
  const statutory = generateStatutoryHolidays(year);

  const days: Day[] = [];

  for (let t = Date.UTC(year, 0, 1); t <= Date.UTC(year, 11, 31); t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const holidayName = statutory.get(date) ?? null;

    let dayType: 'work' | 'rest' | 'legal';
    let isLegalHoliday = false;
    let isObservedOff = false;

    if (holidayName) {
      dayType = 'legal';
      isLegalHoliday = true;
    } else if (isWeekend(date)) {
      dayType = 'rest';
    } else {
      dayType = 'work';
    }

    days.push({
      date,
      year,
      isLegalHoliday,
      isObservedOff,
      isMakeupWork: false,
      holidayName,
      dayType,
      payMultiplier: dayType === 'legal' ? 3 : dayType === 'rest' ? 2 : 1,
      source: 'computed',
      sourceUrl: null,
      notes: '由规则引擎按法定节假日推算',
    });
  }

  return days;
}
