import { Solar, Lunar } from 'lunar-javascript';

/**
 * 万年历内核：公历 ⇄ 农历、干支、生肖、节气、黄历宜忌的换算。
 *
 * 设计取舍：
 *
 * 1. **按需计算，不灌库**。农历/干支/生肖/节气都可以由 `lunar-javascript`
 *    从公历直接推出来，没有必要为 1900–2100 的每一天存一行。数据库只保留
 *    「法定节假日 + 调休」这种需要人工/官方来源的信息；万年历在展示时把两者
 *    叠加：节假日标记来自数据库，农历与节气来自本模块。
 *
 * 2. **结果结构可 JSON 化**。返回的都是纯数据（string / number / string[]），
 *    不含类实例，便于直接进 Fastify 响应体与 Next.js 的 props。
 *
 * 3. **越界年份显式报错**。`lunar-javascript` 只覆盖 1900–2100；越界时
 *    抛 `RangeError`，由 API 层翻译成 400，而不是让库内部静默算出一个
 *    看起来正常、实际错误的农历。
 */

/** 万年历支持的**公历年**下界（lunar-javascript 的有效区间）。 */
export const LUNAR_MIN_YEAR = 1900;
/** 万年历支持的公历年上界。 */
export const LUNAR_MAX_YEAR = 2100;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 一天的农历信息。 */
export interface LunarDateInfo {
  /** 公历日期 `YYYY-MM-DD`。 */
  date: string;
  /** 农历年（如 2026）。 */
  lunarYear: number;
  /** 农历月（1–12 的绝对值，闰月另见 `isLeapMonth`）。 */
  lunarMonth: number;
  /** 农历日（1–30）。 */
  lunarDay: number;
  /** 该农历月是否为闰月。 */
  isLeapMonth: boolean;
  /** 农历月的中文名，含「月」字，如「八月」「闰四月」。 */
  monthZh: string;
  /** 农历日的中文名，如「初一」「廿一」。 */
  dayZh: string;
  /** 农历年生肖，如「马」。 */
  shengXiao: string;
  /** 年柱干支，如「丙午」。 */
  ganzhiYear: string;
  /** 月柱干支。 */
  ganzhiMonth: string;
  /** 日柱干支。 */
  ganzhiDay: string;
  /** 传统节日（农历为主），如「春节」。 */
  festivals: string[];
  /** 其他纪念日/传统节日（公历为主），如「天穿节」。 */
  otherFestivals: string[];
}

/** 一个节气的落点。 */
export interface SolarTermInfo {
  /** 公历日期 `YYYY-MM-DD`。 */
  date: string;
  /** 节气名，如「寒露」。 */
  name: string;
}

/** 单日的黄历详情（宜忌、冲煞、方位、吉神凶煞等）。 */
export interface AlmanacDetail {
  date: string;
  /** 宜。 */
  yi: string[];
  /** 忌。 */
  ji: string[];
  /** 吉神宜趋。 */
  jiShen: string[];
  /** 凶煞宜忌。 */
  xiongSha: string[];
  /** 冲煞，如「冲虎煞南」。 */
  chong: string;
  /** 煞方位，如「南」。 */
  sha: string;
  /** 宿，如「奎」。 */
  xiu: string;
  /** 喜神方位。 */
  xiShen: string;
  /** 福神方位。 */
  fuShen: string;
  /** 财神方位。 */
  caiShen: string;
  /** 彭祖百忌·天干。 */
  pengZuGan: string;
  /** 彭祖百忌·地支。 */
  pengZuZhi: string;
  /** 纳音，如「大驿土」。 */
  naYin: string;
  /** 值神，如「闭」。 */
  zhiXing: string;
  /** 天神，如「白虎」。 */
  tianShen: string;
  /** 天神类型，如「黑道」。 */
  tianShenType: string;
  /** 天神吉凶，如「凶」。 */
  tianShenLuck: string;
  /** 传统节日（农历为主），如「春节」。 */
  festivals: string[];
  /** 其他节日/纪念日，如「天穿节」。 */
  otherFestivals: string[];
}

/** 年份是否落在万年历支持区间内。 */
export function isSupportedLunarYear(year: number): boolean {
  return Number.isInteger(year) && year >= LUNAR_MIN_YEAR && year <= LUNAR_MAX_YEAR;
}

/**
 * 解析并校验 `YYYY-MM-DD`。
 *
 * 先用正则挡形状，再用 UTC 构造 + round-trip 挡「形状对但不存在」的日期
 * （`2026-02-30` 会被 Date 规范化成 3-2，round-trip 不相等即非法）。
 */
export function parseIsoDate(date: string): { year: number; month: number; day: number } | null {
  if (!ISO_DATE.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (
    utc.getUTCFullYear() !== y ||
    utc.getUTCMonth() !== m - 1 ||
    utc.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d };
}

/** 农历月的数字读法（不含「月」字）。 */
const MONTH_DIGITS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'] as const;
const DAY_DIGITS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;

/**
 * 农历日的中文名。
 *
 * 口径与 `lunar-javascript` 的 `getDayInChinese()` **完全一致**：
 * 初一…初九、初十、十一…十九、二十、廿一…廿九、三十。
 *
 * 之所以自己写一份而不是直接调库：数据采集侧要生成黄历表，
 * 万年历侧要返回农历信息，两边必须逐字相同——差一个「初十」，
 * 用户看到的日历和 API 返回的农历就对不上。
 */
export function chineseDayName(day: number): string {
  if (day === 30) return '三十';
  if (day >= 20) {
    const ones = day - 20;
    return ones === 0 ? '二十' : `廿${DAY_DIGITS[ones - 1] ?? ''}`;
  }
  if (day === 10) return '初十';
  if (day < 10) return `初${DAY_DIGITS[day - 1] ?? ''}`;
  return `十${DAY_DIGITS[day - 11] ?? ''}`;
}

/**
 * 农历月的中文名。
 *
 * 十一月读作「冬月」、十二月读作「腊月」，与市面上的万年历一致；
 * 闰月在月名前加「闰」。
 */
export function chineseMonthName(month: number, isLeapMonth: boolean): string {
  const absolute = Math.abs(month);
  const base = MONTH_DIGITS[absolute - 1] ?? String(absolute);
  return `${isLeapMonth ? '闰' : ''}${base}月`;
}

/** 小型有界缓存：万年历按日/按年反复换算，避免重复构造 lunar-javascript 对象。 */
const lunarInfoCache = new Map<string, LunarDateInfo>();
const LUNAR_CACHE_LIMIT = 5000;
const solarTermTableCache = new Map<number, Record<string, Solar>>();
const solarTermListCache = new Map<number, SolarTermInfo[]>();

/** 取某天的农历信息。日期非法或年份越界时抛 `RangeError`。 */
export function getLunarDateInfo(date: string): LunarDateInfo {
  const cached = lunarInfoCache.get(date);
  if (cached) return cached;
  const parsed = parseIsoDate(date);
  if (!parsed) {
    throw new RangeError(`非法日期: ${date}`);
  }
  if (!isSupportedLunarYear(parsed.year)) {
    throw new RangeError(
      `年份超出万年历支持范围: ${parsed.year}（支持 ${LUNAR_MIN_YEAR}–${LUNAR_MAX_YEAR}）`,
    );
  }
  const lunar = Solar.fromYmd(parsed.year, parsed.month, parsed.day).getLunar();
  const rawMonth = lunar.getMonth();
  const isLeapMonth = rawMonth < 0;

  const info: LunarDateInfo = {
    date,
    lunarYear: lunar.getYear(),
    lunarMonth: Math.abs(rawMonth),
    lunarDay: lunar.getDay(),
    isLeapMonth,
    monthZh: chineseMonthName(rawMonth, isLeapMonth),
    dayZh: lunar.getDayInChinese(),
    shengXiao: lunar.getYearShengXiao(),
    ganzhiYear: lunar.getYearInGanZhi(),
    ganzhiMonth: lunar.getMonthInGanZhi(),
    ganzhiDay: lunar.getDayInGanZhi(),
    festivals: lunar.getFestivals(),
    otherFestivals: lunar.getOtherFestivals(),
  };
  if (lunarInfoCache.size >= LUNAR_CACHE_LIMIT) lunarInfoCache.clear();
  lunarInfoCache.set(date, info);
  return info;
}

/** 取某天的黄历详情（宜忌、冲煞、方位、吉神凶煞、彭祖百忌等）。 */
export function getAlmanacDetail(date: string): AlmanacDetail {
  const parsed = parseIsoDate(date);
  if (!parsed) {
    throw new RangeError(`非法日期: ${date}`);
  }
  if (!isSupportedLunarYear(parsed.year)) {
    throw new RangeError(
      `年份超出万年历支持范围: ${parsed.year}（支持 ${LUNAR_MIN_YEAR}–${LUNAR_MAX_YEAR}）`,
    );
  }
  const lunar = Solar.fromYmd(parsed.year, parsed.month, parsed.day).getLunar();
  const sha = lunar.getDaySha();
  const chongShengXiao = lunar.getDayChongShengXiao();

  return {
    date,
    yi: lunar.getDayYi(),
    ji: lunar.getDayJi(),
    jiShen: lunar.getDayJiShen(),
    xiongSha: lunar.getDayXiongSha(),
    chong: `冲${chongShengXiao}煞${sha}`,
    sha,
    xiu: lunar.getXiu(),
    xiShen: lunar.getDayPositionXiDesc(),
    fuShen: lunar.getDayPositionFuDesc(),
    caiShen: lunar.getDayPositionCaiDesc(),
    pengZuGan: lunar.getPengZuGan(),
    pengZuZhi: lunar.getPengZuZhi(),
    naYin: lunar.getDayNaYin(),
    zhiXing: lunar.getZhiXing(),
    tianShen: lunar.getDayTianShen(),
    tianShenType: lunar.getDayTianShenType(),
    tianShenLuck: lunar.getDayTianShenLuck(),
    festivals: lunar.getFestivals(),
    otherFestivals: lunar.getOtherFestivals(),
  };
}

/**
 * 取某个**公历年**内的全部 24 个节气及其公历落点。
 *
 * 实现说明：`lunar-javascript` 的 `getJieQiTable()` 返回的是「以春节所在
 * 公历年计」的整张节气表，跨度约 15 个月——它恰好完整覆盖了目标公历年的
 * 1 月 1 日到 12 月 31 日之间的所有节气。因此这里取 `1 月 1 日` 所属农历年的
 * 节气表，再按公历年过滤并按日期去重排序。
 *
 * 边界：1900 年的节气表可能不完整（库的农历数据从 1900 年起），
 * 此时返回已有的条目，不补造。
 */
export function getSolarTermsOfYear(year: number): SolarTermInfo[] {
  const cached = solarTermListCache.get(year);
  if (cached) return cached.map((item) => ({ ...item }));
  if (!isSupportedLunarYear(year)) {
    throw new RangeError(
      `年份超出万年历支持范围: ${year}（支持 ${LUNAR_MIN_YEAR}–${LUNAR_MAX_YEAR}）`,
    );
  }
  const byDate = new Map<string, string>();
  for (const solar of Object.values(solarTermTable(year))) {
    const ymd = solar.toYmd();
    if (!ymd.startsWith(`${year}-`)) continue;
    const name = solar.getLunar().getJieQi();
    if (!name) continue;
    if (!byDate.has(ymd)) byDate.set(ymd, name);
  }
  const list = Array.from(byDate.entries())
    .map(([date, name]) => ({ date, name }))
    .sort((a, b) => a.date.localeCompare(b.date));
  solarTermListCache.set(year, list);
  return list.map((item) => ({ ...item }));
}

/**
 * 取某个公历年的指定节气的公历日期。
 *
 * 清明、冬至这类节气在表里可能出现两次（相邻两个农历年的同名字节气），
 * 因此按目标公历年过滤后再匹配。
 */
export function getSolarTermDate(year: number, name: string): string | null {
  if (!isSupportedLunarYear(year)) {
    throw new RangeError(
      `年份超出万年历支持范围: ${year}（支持 ${LUNAR_MIN_YEAR}–${LUNAR_MAX_YEAR}）`,
    );
  }
  for (const solar of Object.values(solarTermTable(year))) {
    const ymd = solar.toYmd();
    if (!ymd.startsWith(`${year}-`)) continue;
    if (solar.getLunar().getJieQi() === name) return ymd;
  }
  return null;
}

/** 某公历年的节气表（内部复用，避免每个函数各建一次）。 */
function solarTermTable(year: number): Record<string, Solar> {
  const cached = solarTermTableCache.get(year);
  if (cached) return cached;
  const table = Solar.fromYmd(year, 1, 1).getLunar().getJieQiTable();
  solarTermTableCache.set(year, table);
  return table;
}

/**
 * 农历日期 → 公历 ISO 日期。农历日期非法时抛错。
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
 * 农历某月的最后一天（29 或 30）。
 *
 * 农历月只有 29/30 两种长度：先试 30，非法则回退 29。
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
 * 求某个公历年的除夕（农历腊月最后一天）日期。
 *
 * 公历 X 年的除夕落在农历 X−1 年腊月的最后一天——这是「上一年」的除夕，
 * 容易算错，所以单独成函数而不是内联在调用处。
 */
export function getChuxiDateForSolarYear(solarYear: number): string {
  // 农历 X 年的正月初一必须落在公历 X 年，否则该年的除夕无从谈起——
  // 直接报错，不让下游拿到一个错年份的日期。
  const springSolar = Lunar.fromYmd(solarYear, 1, 1).getSolar();
  if (springSolar.getYear() !== solarYear) {
    throw new RangeError(
      `农历 ${solarYear} 年的春节落在公历 ${springSolar.getYear()} 年，与公历 ${solarYear} 年不符`,
    );
  }
  const lastDay = lastDayOfLunarMonth(solarYear - 1, 12);
  return lunarToSolar(solarYear - 1, 12, lastDay);
}

/** 某天的农历年干支，如「丙午」。 */
export function getLunarYear(date: string): string {
  const parsed = requireParsedDate(date);
  return Solar.fromYmd(parsed.year, parsed.month, parsed.day).getLunar().getYearInGanZhi();
}

/** 某天的农历月与日。 */
export function getLunarMonthDay(date: string): { month: number; day: number } {
  const parsed = requireParsedDate(date);
  const lunar = Solar.fromYmd(parsed.year, parsed.month, parsed.day).getLunar();
  return { month: lunar.getMonth(), day: lunar.getDay() };
}

/** 某天的日柱干支，如「戊申」。 */
export function getGanzhiDay(date: string): string {
  const parsed = requireParsedDate(date);
  return Solar.fromYmd(parsed.year, parsed.month, parsed.day).getLunar().getDayInGanZhi();
}

/** 解析并校验日期，失败即抛 `RangeError`。内部复用，避免每个函数重复校验。 */
function requireParsedDate(date: string): { year: number; month: number; day: number } {
  const parsed = parseIsoDate(date);
  if (!parsed) {
    throw new RangeError(`非法日期: ${date}`);
  }
  if (!isSupportedLunarYear(parsed.year)) {
    throw new RangeError(
      `年份超出万年历支持范围: ${parsed.year}（支持 ${LUNAR_MIN_YEAR}–${LUNAR_MAX_YEAR}）`,
    );
  }
  return parsed;
}
