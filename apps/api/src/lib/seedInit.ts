import type { DataStore } from '@holiday/db';
import type { Almanac, Day, Horoscope } from '@holiday/shared';
import { dateRange } from '@holiday/shared';
import { generateDaysForYear } from '@holiday/shared/holiday-rules';
import { generateAlmanacRow } from '@holiday/shared/almanac';
import { generateHoroscope, ZODIAC_SIGNS } from '@holiday/shared/horoscope';

export interface SeedInitReport {
  years: number[];
  /** 本次写入的节假日天数（已存在官方/手工数据的年份保留原数据，不覆盖）。 */
  days: number;
  /** 本次补写的黄历天数（仅补缺失日期，保留已有手工数据）。 */
  almanac: number;
  /** 本次写入的星座运势条数。 */
  horoscope: number;
  /** 数据库中的静态种子总数。 */
  zodiacSigns: number;
  holidaysMeta: number;
  pensionBases: number;
  /** 已有 days 数据、保留不重写的年份。 */
  skippedYears: number[];
}

/**
 * 初始化第 4 页：写入站点运行所需的全部基础种子数据。
 *
 * - 静态种子（星座、节日元数据、各省计发基数）由数据库打开/迁移时自动写入，
 *   这里统计数量确认写入成功；
 * - 年度内容：为指定年份生成并写入 days（法定节假日/调休）、almanac（黄历）、
 *   horoscope（12 星座每日运势）。已有 days 的年份不覆盖（保护官方/手工修正），
 *   黄历只补缺失日期。
 *
 * 注意：本函数不自行开启事务，调用方应置于事务中（初始化时与管理员/设置写入同一事务）。
 */
export async function seedInitialData(
  db: DataStore,
  requestedYears: number[],
): Promise<SeedInitReport> {
  const years = Array.from(
    new Set(
      requestedYears.filter(
        (year): year is number => Number.isInteger(year) && year >= 1900 && year <= 2100,
      ),
    ),
  ).sort((a, b) => a - b);

  const daysToWrite: Day[] = [];
  const almanacToWrite: Almanac[] = [];
  const horoscopeToWrite: Horoscope[] = [];
  const skippedYears: number[] = [];

  for (const year of years) {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const dates = dateRange(start, end);

    const existingDays = await db.getDaysByYear(year);
    if (existingDays.length > 0) {
      skippedYears.push(year);
    } else {
      daysToWrite.push(...generateDaysForYear(year));
    }

    const existingAlmanac = await db.getAlmanacRange(start, end);
    const existingAlmanacDates = new Set(existingAlmanac.map((item) => item.date));
    for (const date of dates) {
      if (!existingAlmanacDates.has(date)) almanacToWrite.push(generateAlmanacRow(date));
    }

    for (const date of dates) {
      for (const sign of ZODIAC_SIGNS) {
        horoscopeToWrite.push(generateHoroscope(date, sign));
      }
    }
  }

  for (const day of daysToWrite) await db.upsertDay(day);
  for (const row of almanacToWrite) await db.upsertAlmanac(row);
  for (const row of horoscopeToWrite) await db.upsertHoroscope(row);

  const [zodiacSigns, holidaysMeta, pensionBases] = await Promise.all([
    db.getAllZodiacSigns(),
    db.getAllHolidaysMeta(),
    db.listPensionBases(),
  ]);

  return {
    years,
    days: daysToWrite.length,
    almanac: almanacToWrite.length,
    horoscope: horoscopeToWrite.length,
    zodiacSigns: zodiacSigns.length,
    holidaysMeta: holidaysMeta.length,
    pensionBases: pensionBases.length,
    skippedYears,
  };
}
