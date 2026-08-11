import { Lunar, Solar } from 'lunar-javascript';

/**
 * Convert a lunar (year, month, day) to a solar ISO date string `YYYY-MM-DD`.
 * Throws if the lunar date is invalid for the given year.
 */
export function lunarToSolar(year: number, month: number, day: number): string {
  const lunar = Lunar.fromYmd(year, month, day);
  const solar = lunar.getSolar();
  const y = solar.getYear();
  const m = String(solar.getMonth()).padStart(2, '0');
  const d = String(solar.getDay()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Find the last day (29 or 30) of lunar month `month` for the given lunar year.
 * Uses the rule that lunar months are either 29 or 30 days; we try 30 first,
 * falling back to 29 if 30 is invalid for that year.
 */
export function lastDayOfLunarMonth(year: number, month: number): number {
  try {
    Lunar.fromYmd(year, month, 30);
    return 30;
  } catch {
    return 29;
  }
}

/**
 * Return the solar ISO date for 除夕 (the last day of lunar 12th month) for the
 * 春节 that falls in the given solar year. For solar year X, 春节 is lunar year
 * X's 1/1 (when 春节 falls in solar X), and 除夕 is the last day of lunar year
 * (X-1)'s 12th month. The lunar month may have 29 or 30 days; we discover the
 * right last day via lastDayOfLunarMonth.
 */
export function getChuxiDateForSolarYear(solarYear: number): string {
  // 春节 of solar year X is the 1st day of lunar year X (when it falls in solar X).
  const lunarYear = solarYear;
  const springSolar = Lunar.fromYmd(lunarYear, 1, 1).getSolar();
  if (springSolar.getYear() !== solarYear) {
    // Edge case: lunar year X's 1/1 falls in solar year X-1 (very rare; e.g.
    // 春节 = Jan 29 2025 would be solar 2025's 春节, but lunar 2025's 1/1 is
    // also Jan 29 2025). For our purposes, skip — caller should not pass
    // solarYear=2025 then expect lunar 2025's 1/1 to be the 春节.
    // Per brief: if not in solar X, skip the edge case.
    throw new Error(
      `Spring festival of lunar year ${lunarYear} falls in solar ${springSolar.getYear()}, not ${solarYear}`,
    );
  }
  const lastDay = lastDayOfLunarMonth(lunarYear - 1, 12);
  return lunarToSolar(lunarYear - 1, 12, lastDay);
}

export function getLunarYear(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  return solar.getLunar().getYearInGanZhi();
}

export function getLunarMonthDay(date: string): { month: number; day: number } {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  const lunar = solar.getLunar();
  return { month: lunar.getMonth(), day: lunar.getDay() };
}

export function getGanzhiDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  return solar.getLunar().getDayInGanZhi();
}
