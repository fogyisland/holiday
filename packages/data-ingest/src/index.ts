import { generateDaysForYear } from './sources/daysRulesEngine.js';
import { generateAlmanac } from './sources/almanacGenerator.js';
import { generateHoroscope, ZODIAC_SIGNS } from './sources/horoscopeGenerator.js';
import { validateDays } from './validators/daysValidator.js';
import { persistDays, persistAlmanac, persistHoroscope } from './persist.js';
import { fetchAndParseYear } from './sources/govCn.js';
import type { Day as DayType, Horoscope } from '@holiday/shared';
import type { ParsedNotice } from './parsers/holidayNotice.js';
import { dateRange } from '@holiday/shared';

export interface IngestResult {
  year: number;
  days: number;
  almanac: number;
  horoscope: number;
  source: 'official' | 'computed';
}

export async function ingestYear(year: number, dbPath: string): Promise<IngestResult> {
  console.log(`[ingest] year=${year} starting...`);

  const fetched = await fetchAndParseYear(year);
  let days: DayType[] = generateDaysForYear(year);

  if (fetched) {
    days = applyOfficialOverrides(days, fetched);
    console.log(`[ingest] applied official notices for ${year}`);
  } else {
    console.log(`[ingest] no official notice for ${year}; using computed`);
  }

  const valid = validateDays(days);
  if (!valid.ok) {
    throw new Error(`Validation failed: ${valid.errors.join('; ')}`);
  }

  persistDays(dbPath, days);

  const dates = dateRange(`${year}-01-01`, `${year}-12-31`);
  const almanac = dates.map((d) => generateAlmanac(d));
  persistAlmanac(dbPath, almanac);

  const horoscope: Horoscope[] = [];
  for (const d of dates) {
    for (const sign of ZODIAC_SIGNS) {
      horoscope.push(generateHoroscope(d, sign));
    }
  }
  persistHoroscope(dbPath, horoscope);

  return {
    year,
    days: days.length,
    almanac: almanac.length,
    horoscope: horoscope.length,
    source: fetched ? 'official' : 'computed',
  };
}

/**
 * Stub for Task 9: merge official notice overrides into computed days.
 * Currently returns the computed days unchanged.
 */
function applyOfficialOverrides(days: DayType[], _notice: ParsedNotice): DayType[] {
  return days;
}