import { Solar } from 'lunar-javascript';

/**
 * 八字（四柱）计算。
 *
 * ## 口径
 *
 * - **年柱**以**立春**分界，不是元旦——这是八字与公历最大的差别；
 * - **月柱**以十二"节"分界（立春→寅月、惊蛰→卯月……），不是自然月；
 * - **日柱**用儒略日推 60 甲子；
 * - **时柱**用五鼠遁从日干推出，23:00 起算子时（早子时/晚子时的分歧不展开，
 *   本模块取「子时从 23:00 开始」这一常见排法）。
 *
 * 节气日期取自 lunar-javascript 的节气表（精确到日）。
 *
 * ## 用途声明
 *
 * 八字属**传统文化**范畴。本模块只做换算与五行统计，
 * 不做吉凶断语；站点里一切与八字相关的结论都标注为"文化娱乐参考"。
 */

/** 十天干。 */
export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const;

/** 十二地支。 */
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;

/** 五行。 */
export type Element = 'wood' | 'fire' | 'earth' | 'metal' | 'water';

export const ELEMENT_NAMES: Record<Element, string> = {
  wood: '木',
  fire: '火',
  earth: '土',
  metal: '金',
  water: '水',
};

/** 天干五行。 */
const STEM_ELEMENTS: readonly Element[] = [
  'wood',
  'wood',
  'fire',
  'fire',
  'earth',
  'earth',
  'metal',
  'metal',
  'water',
  'water',
];

/** 地支五行（本气，不含藏干加权——保持口径简单透明）。 */
const BRANCH_ELEMENTS: readonly Element[] = [
  'water',
  'earth',
  'wood',
  'wood',
  'earth',
  'fire',
  'fire',
  'earth',
  'metal',
  'metal',
  'earth',
  'water',
];

/** 十二"节" → 月支。立春起寅月。 */
const MONTH_TERMS: ReadonlyArray<{ term: string; branch: number }> = [
  { term: '立春', branch: 2 },
  { term: '惊蛰', branch: 3 },
  { term: '清明', branch: 4 },
  { term: '立夏', branch: 5 },
  { term: '芒种', branch: 6 },
  { term: '小暑', branch: 7 },
  { term: '立秋', branch: 8 },
  { term: '白露', branch: 9 },
  { term: '寒露', branch: 10 },
  { term: '立冬', branch: 11 },
  { term: '大雪', branch: 0 },
  { term: '小寒', branch: 1 },
];

/** 一柱。 */
export interface Pillar {
  stem: string;
  branch: string;
  /** 天干五行。 */
  stemElement: Element;
  /** 地支五行。 */
  branchElement: Element;
}

/** 完整的八字。 */
export interface Bazi {
  /** 公历出生日期。 */
  date: string;
  /** 出生小时（0–23）；未给则时柱按子时算。 */
  birthHour: number | null;
  /** 年柱。 */
  year: Pillar;
  /** 月柱。 */
  month: Pillar;
  /** 日柱。 */
  day: Pillar;
  /** 时柱。 */
  hour: Pillar;
  /** 五行计数（八个字各算一次）。 */
  elementCounts: Record<Element, number>;
  /** 缺或多出来的五行（计数最少的两项）。 */
  weakest: Element[];
  /** 五行最旺（计数最多的那一项）。 */
  strongest: Element;
  /** 用到的节气分界说明。 */
  boundaryNote: string;
}

/**
 * 取若干年的节气日期表。
 *
 * 关键点：一张节气表会横跨约 15 个月，同一个节气名可能出现**两次**
 * （如 2000 年的立春既有 2000-02-04 也可能有 2001-02-04 在同一张表里）。
 * 所以这里按名字收集**全部**日期，取用时再按目标年份挑——
 * 直接用 Map 覆盖会把下一年的立春写进来，年柱就全错了。
 */
function solarTermDates(years: number[]): Map<string, string[]> {
  const table = new Map<string, string[]>();
  for (const year of years) {
    const jieQi = Solar.fromYmd(year, 1, 1).getLunar().getJieQiTable();
    for (const solar of Object.values(jieQi)) {
      const name = solar.getLunar().getJieQi();
      if (!name) continue;
      const list = table.get(name) ?? [];
      list.push(solar.toYmd());
      table.set(name, list);
    }
  }
  for (const [name, list] of table) {
    table.set(name, [...new Set(list)].sort());
  }
  return table;
}

/** 从同名节气的多个日期里，挑出属于 targetYear 的那个。 */
function pickTermDate(
  terms: Map<string, string[]>,
  name: string,
  targetYear: number,
): string | null {
  const list = terms.get(name) ?? [];
  const sameYear = list.find((date) => date.startsWith(`${targetYear}-`));
  if (sameYear) return sameYear;
  return list[0] ?? null;
}

/** 儒略日数（1970-01-01 的 JDN = 2440588）。 */
function julianDayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const utc = Date.UTC(y, m - 1, d);
  return Math.floor(utc / 86_400_000) + 2440588;
}

/** 造一柱。 */
function makePillar(stemIndex: number, branchIndex: number): Pillar {
  const stem = STEMS[((stemIndex % 10) + 10) % 10]!;
  const branch = BRANCHES[((branchIndex % 12) + 12) % 12]!;
  return {
    stem,
    branch,
    stemElement: STEM_ELEMENTS[((stemIndex % 10) + 10) % 10]!,
    branchElement: BRANCH_ELEMENTS[((branchIndex % 12) + 12) % 12]!,
  };
}

/**
 * 计算八字。
 *
 * @param date 公历出生日期 `YYYY-MM-DD`
 * @param hour 出生小时 0–23；不给则时柱按 23:00 的子时算（并在 boundaryNote 里说明）。
 */
export function calculateBazi(date: string, hour?: number | null): Bazi {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  if (!y || !m || !d) throw new RangeError(`非法日期：${date}`);

  const terms = solarTermDates([y - 1, y]);
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  // —— 年柱：以立春为界 ——
  const lichun = pickTermDate(terms, '立春', y);
  const solarYear = lichun && iso >= lichun ? y : y - 1;
  const yearStem = (solarYear - 4) % 10;
  const yearBranch = (solarYear - 4) % 12;

  // —— 月柱：以"节"分界 ——
  // 把所有"节"的日期摊平后按时间排序，取**不晚于出生日**的最近一个。
  // 不能按数组顺序取：小寒（1 月）在数组里排在最后，但时间上却是全年最早，
  // 直接按数组覆盖会把 10 月的酉月错判成丑月。
  const termPoints: Array<{ date: string; branch: number; term: string }> = [];
  for (const entry of MONTH_TERMS) {
    for (const date of terms.get(entry.term) ?? []) {
      termPoints.push({ date, branch: entry.branch, term: entry.term });
    }
  }
  termPoints.sort((a, b) => a.date.localeCompare(b.date));

  const monthPoint = termPoints.filter((point) => point.date <= iso).pop();
  const monthBranch = monthPoint?.branch ?? 1; // 兜底：丑月
  const boundaryTerm = monthPoint?.term ?? '小寒';
  // 五虎遁：年干 → 寅月天干
  const yinStem = ((yearStem % 5) * 2 + 2) % 10;
  const monthStem = (yinStem + (monthBranch - 2 + 12) % 12) % 10;

  // —— 日柱：儒略日 + 60 甲子 ——
  const dayIndex = (julianDayNumber(iso) + 49) % 60;
  const dayStem = dayIndex % 10;
  const dayBranch = dayIndex % 12;

  // —— 时柱：五鼠遁 + 时支 ——
  const effectiveHour = hour ?? 23;
  const hourBranch = Math.floor(((effectiveHour + 1) % 24) / 2);
  const ziStem = ((dayStem % 5) * 2) % 10;
  const hourStem = (ziStem + hourBranch) % 10;

  const year = makePillar(yearStem, yearBranch);
  const month = makePillar(monthStem, monthBranch);
  const day = makePillar(dayStem, dayBranch);
  const hourPillar = makePillar(hourStem, hourBranch);

  const elementCounts: Record<Element, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const pillar of [year, month, day, hourPillar]) {
    elementCounts[pillar.stemElement] += 1;
    elementCounts[pillar.branchElement] += 1;
  }

  const entries = Object.entries(elementCounts) as Array<[Element, number]>;
  const sorted = [...entries].sort((a, b) => a[1] - b[1]);
  const weakest = sorted.slice(0, 2).map(([element]) => element);
  const strongest: Element = sorted[sorted.length - 1]![0];

  return {
    date: iso,
    birthHour: hour ?? null,
    year,
    month,
    day,
    hour: hourPillar,
    elementCounts,
    weakest,
    strongest,
    boundaryNote:
      `年柱以立春（${lichun ?? '未知'}）为界，月柱以${boundaryTerm}为界` +
      (hour === undefined || hour === null ? '；未填出生时间，时柱按子时（23 时）计' : ''),
  };
}

/** 八字排成一行。 */
export function formatBazi(bazi: Bazi): string {
  return `${bazi.year.stem}${bazi.year.branch} ${bazi.month.stem}${bazi.month.branch} ${bazi.day.stem}${bazi.day.branch} ${bazi.hour.stem}${bazi.hour.branch}`;
}
