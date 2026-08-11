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
 * Merge official notice overrides into a computed days list.
 *
 * For each parsed holiday range, marks the in-range days as `legal` with the
 * given holiday name, multiplier=3, and source='official'. For each parsed
 * makeup-work date, marks the day as `work`, isMakeupWork=true,
 * multiplier=1, and source='official'. Days outside any override window
 * retain their original (computed) values.
 *
 * Exported for direct testing; `ingestYear` is the normal caller.
 */
export function applyOfficialOverrides(days: DayType[], notice: ParsedNotice): DayType[] {
  const map = new Map(days.map((d) => [d.date, d] as const));
  const overrideSource: 'official' = 'official';

  for (const h of notice.holidays) {
    const dates = dateRange(h.start, h.end);
    for (const date of dates) {
      const existing = map.get(date);
      if (existing) {
        map.set(date, {
          ...existing,
          dayType: 'legal',
          holidayName: h.name,
          isLegalHoliday: true,
          payMultiplier: 3,
          source: overrideSource,
          notes: '国务院公告',
        });
      }
    }
  }

  for (const date of notice.makeupWork) {
    const existing = map.get(date);
    if (existing) {
      map.set(date, {
        ...existing,
        dayType: 'work',
        isMakeupWork: true,
        payMultiplier: 1,
        source: overrideSource,
        notes: '调休补班',
      });
    }
  }

  return Array.from(map.values());
}