import type { Day } from '@holiday/shared';

export function validateDays(days: Day[]): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const day of days) {
    if (seen.has(day.date)) {
      errors.push(`Duplicate date: ${day.date}`);
    }
    seen.add(day.date);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) {
      errors.push(`Invalid date format: ${day.date}`);
    }

    if (day.dayType === 'legal' && !day.isLegalHoliday) {
      errors.push(`${day.date}: dayType=legal but isLegalHoliday=false`);
    }
    if (day.dayType === 'legal' && !day.holidayName) {
      errors.push(`${day.date}: dayType=legal but no holidayName`);
    }
    if (day.dayType === 'legal' && day.payMultiplier !== 3) {
      errors.push(`${day.date}: legal day must have multiplier 3, got ${day.payMultiplier}`);
    }
    if (day.dayType === 'rest' && day.payMultiplier !== 2) {
      errors.push(`${day.date}: rest day must have multiplier 2, got ${day.payMultiplier}`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true };
}
