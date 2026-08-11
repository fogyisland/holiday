import { generateDaysForYear } from './sources/daysRulesEngine.js';
import { generateAlmanac } from './sources/almanacGenerator.js';
import { generateHoroscope, ZODIAC_SIGNS } from './sources/horoscopeGenerator.js';
import { validateDays } from './validators/daysValidator.js';
import { persistDays, persistAlmanac, persistHoroscope } from './persist.js';
import { fetchAndParseYear } from './sources/govCn.js';
import type { Day as DayType, Horoscope } from '@holiday/shared';
import type { ParsedNotice } from './parsers/holidayNotice.js';
import { dateRange } from '@holiday/shared';
import { dirname } from 'node:path';
import { mkdirSync } from 'node:fs';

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

/**
 * Parse a sequence of CLI args into an array of years.
 *
 * Supports two shapes:
 *   --regenerate --years 2026 2027 2028
 *   --regenerate 2026 2027 2028
 *
 * Returns only positive integer years; non-numeric entries are ignored.
 */
function parseYearsArgs(args: string[]): number[] {
  const stopIdx = args.indexOf('--years');
  const tail = stopIdx >= 0 ? args.slice(stopIdx + 1) : args.slice(1);
  const out: number[] = [];
  for (const tok of tail) {
    if (tok.startsWith('--')) break;
    const n = Number(tok);
    if (Number.isInteger(n) && n > 0) out.push(n);
  }
  return out;
}

/**
 * CLI entrypoint. Invoked when this module is the process entry (e.g.
 * `node packages/data-ingest/dist/index.js --regenerate --years 2026`).
 *
 * Subcommands:
 *   --regenerate --years Y1 [Y2 ...]   ingest each year into DB_PATH
 *   --validate --year Y                run validateDays on a generated year
 *   --poll                             TODO: discover gov.cn slugs
 *
 * Exit codes:
 *   0  success / OK
 *   1  failure (invalid args, validation errors, runtime errors)
 */
export async function main(argv: string[]): Promise<number> {
  const cmd = argv[0];
  const dbPath = process.env.DB_PATH ?? 'data/holiday.db';

  if (cmd === '--regenerate') {
    const years = parseYearsArgs(argv);
    if (years.length === 0) {
      console.error('Error: --regenerate requires at least one --years value');
      return 1;
    }
    mkdirSync(dirname(dbPath), { recursive: true });
    for (const year of years) {
      const result = await ingestYear(year, dbPath);
      console.log(
        `[ingest] year=${result.year} days=${result.days} almanac=${result.almanac} horoscope=${result.horoscope} source=${result.source}`,
      );
    }
    return 0;
  }

  if (cmd === '--validate') {
    const yIdx = argv.indexOf('--year');
    const year = Number(yIdx >= 0 ? argv[yIdx + 1] : argv[1]);
    if (!Number.isInteger(year) || year <= 0) {
      console.error('Error: --validate requires --year YYYY');
      return 1;
    }
    const days = generateDaysForYear(year);
    const result = validateDays(days);
    if (result.ok) {
      console.log(`OK`);
      return 0;
    }
    for (const err of result.errors) console.error(err);
    return 1;
  }

  if (cmd === '--poll') {
    console.log('[poll] TODO: discover gov.cn slugs and persist notices');
    return 0;
  }

  console.error(`Unknown command: ${String(cmd)}`);
  console.error('Usage:');
  console.error('  --regenerate --years Y1 [Y2 ...]');
  console.error('  --validate  --year YYYY');
  console.error('  --poll');
  return 1;
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    const entryUrl = new URL(`file://${process.argv[1]}`).href;
    const selfUrl = new URL(import.meta.url).href;
    return entryUrl === selfUrl;
  } catch {
    return process.argv[1].endsWith('index.js') || process.argv[1].endsWith('index.ts');
  }
}

if (isMainModule()) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exit(code);
    })
    .catch((err: unknown) => {
      console.error(err);
      process.exit(1);
    });
}