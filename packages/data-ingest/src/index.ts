import { generateDaysForYear, applyOfficialOverrides } from './sources/daysRulesEngine.js';
import { generateAlmanac } from './sources/almanacGenerator.js';
import { generateHoroscope, ZODIAC_SIGNS } from './sources/horoscopeGenerator.js';
import { validateDays } from './validators/daysValidator.js';
import { persistYear } from './persist.js';
import { fetchAndParseYear, discoverNotice } from '@holiday/shared/govCn';
import type { Day as DayType, Horoscope } from '@holiday/shared';
import type { ParsedNotice } from './parsers/holidayNotice.js';
import { dateRange } from '@holiday/shared';
// 走子路径导入：`@holiday/shared` 的主入口**不**导出 `holidayRules`，
// 因为它依赖 lunar-javascript，而 web 端从主入口取类型——
// 让主入口带上农历库会把 400KB 打进前端 bundle。
import { generateStatutoryHolidays } from '@holiday/shared/holiday-rules';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync, mkdirSync } from 'node:fs';

export interface IngestResult {
  year: number;
  days: number;
  almanac: number;
  horoscope: number;
  source: 'official' | 'computed';
  /** 官方公告的地址；`source` 为 computed 时为 null。 */
  sourceUrl: string | null;
  /**
   * days 是否真的写入了。
   *
   * 为 false 说明本轮回退到推算值，但库里已有的 official/manual 数据
   * 受保护而未被覆盖（年份数据仍是完整的）。
   */
  daysWritten?: boolean;
  /** `daysWritten` 为 false 时的原因。 */
  skippedReason?: string | null;
}

/**
 * 取某年官方公告的函数。
 *
 * 做成可注入的：测试用它塞一份固定公告，**不依赖网络**；
 * 生产用默认实现，真去 gov.cn 抓。
 */
export type NoticeFetcher = (
  year: number,
) => Promise<{ notice: ParsedNotice; sourceUrl: string } | null>;

export interface IngestOptions {
  /** 覆盖公告获取方式。默认走 gov.cn 检索 + 抓取。 */
  fetchNotice?: NoticeFetcher;
  /**
   * 允许推算值覆盖已有的 official/manual 数据。
   *
   * 默认 false：一次网络抽风不该把真公告降级成推算值。
   * 确实要重建（例如修正历史规则）时显式传 true。
   */
  allowComputedOverwrite?: boolean;
}

export async function ingestYear(
  year: number,
  dbPath: string,
  options: IngestOptions = {},
): Promise<IngestResult> {
  console.log(`[ingest] year=${year} starting...`);

  const fetchNotice = options.fetchNotice ?? fetchAndParseYear;
  const fetched = await fetchNotice(year);
  let days: DayType[] = generateDaysForYear(year);
  let sourceUrl: string | null = null;

  if (fetched) {
    days = applyOfficialOverrides(days, fetched.notice, fetched.sourceUrl);
    sourceUrl = fetched.sourceUrl;
    console.log(`[ingest] applied official notices for ${year} (${sourceUrl})`);
  } else {
    console.log(`[ingest] no official notice for ${year}; using computed`);
  }

  const valid = validateDays(days);
  if (!valid.ok) {
    throw new Error(`Validation failed: ${valid.errors.join('; ')}`);
  }

  // 先把全年的计算做完再写库：生成阶段报错不会留下半截数据。
  const dates = dateRange(`${year}-01-01`, `${year}-12-31`);
  const almanac = dates.map((d) => generateAlmanac(d));

  const horoscope: Horoscope[] = [];
  for (const d of dates) {
    for (const sign of ZODIAC_SIGNS) {
      horoscope.push(generateHoroscope(d, sign));
    }
  }

  // 三表一个事务：任一写入失败就整年回滚，而不是留下「有 days 没黄历」的半截数据。
  const written = await persistYear(
    dbPath,
    { days, almanac, horoscope },
    {
      source: fetched ? 'official' : 'computed',
      allowComputedOverwrite: options.allowComputedOverwrite,
    },
  );
  if (written.skippedReason) {
    console.log(`[ingest] ${year} skipped days rewrite: ${written.skippedReason}`);
  }

  return {
    year,
    days: days.length,
    almanac: almanac.length,
    horoscope: horoscope.length,
    source: fetched ? 'official' : 'computed',
    sourceUrl,
    daysWritten: written.daysWritten,
    skippedReason: written.skippedReason,
  };
}

/**
 * Merge official notice overrides into a computed days list.
 *
 * 公告给的是**放假安排**，不是法定节假日清单：
 * - 放假区间内的**法定节假日当天** → `legal`，倍数 3，`isLegalHoliday = true`；
 * - 放假区间内的**其余日子**（连休出来的休息日）→ `rest`，倍数 2，
 *   `isObservedOff = true`，保留节日名以便日历上显示「国庆节」；
 * - 公告点名的**补班日** → `work`，倍数 1，`isMakeupWork = true`。
 *
 * 法定节假日当天的判定来自 `generateStatutoryHolidays(year)`——
 * 《全国年节及纪念日放假办法》按年份给出的法定假日清单（2024 年及以前 11 天，
 * 2025 年起 13 天），与公告的放假天数无关。
 * 混为一谈会让加班费多算：2026 年春节放 9 天，只有 3 天是法定节假日。
 *
 * 区间外的日子保留规则引擎的结果（普通周末/工作日）。
 *
 * Exported for direct testing; `ingestYear` is the normal caller.
 */
export { applyOfficialOverrides };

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
 *   --poll                             检索并采集当年及未来两年的 gov.cn 公告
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
    // 检索当年及未来两年的国务院公告，有公告的年份执行采集（无公告则跳过，不降级已有官方数据）。
    const baseYear = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }).slice(0, 4));
    const years = [baseYear, baseYear + 1, baseYear + 2];
    mkdirSync(dirname(dbPath), { recursive: true });
    let found = 0;
    for (const year of years) {
      const discovered = await discoverNotice(year);
      if (!discovered) {
        console.log(`[poll] ${year}: 未检索到节假日公告，跳过`);
        continue;
      }
      found += 1;
      console.log(`[poll] ${year}: 发现公告 ${discovered.title} -> ${discovered.url}`);
      const result = await ingestYear(year, dbPath);
      console.log(`[poll] ${year}: source=${result.source} daysWritten=${result.daysWritten ?? true}`);
    }
    console.log(`[poll] 完成，共发现 ${found} 份公告`);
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
    const entryUrl = pathToFileURL(process.argv[1]).href;
    const selfUrl = new URL(import.meta.url).href;
    return entryUrl === selfUrl;
  } catch {
    return process.argv[1].endsWith('index.js') || process.argv[1].endsWith('index.ts');
  }
}

if (isMainModule()) {
  try {
    const envPath = join(process.cwd(), '.env');
    if (existsSync(envPath)) process.loadEnvFile(envPath);
  } catch {
    // 忽略
  }
  main(process.argv.slice(2))
    .then((code) => {
      process.exit(code);
    })
    .catch((err: unknown) => {
      console.error(err);
      process.exit(1);
    });
}
