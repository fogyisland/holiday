export type DayType = 'work' | 'rest' | 'legal';

export type Source = 'official' | 'computed' | 'manual';

export interface Day {
  date: string;
  year: number;
  isLegalHoliday: boolean;
  isObservedOff: boolean;
  isMakeupWork: boolean;
  holidayName: string | null;
  dayType: DayType;
  payMultiplier: number;
  source: Source;
  sourceUrl: string | null;
  notes: string | null;
}

export type SalaryPeriod = 'monthly' | 'daily' | 'hourly';

export interface PayInput {
  startDate: string;
  endDate: string;
  baseSalary: number;
  salaryPeriod: SalaryPeriod;
  dayOverrides?: Record<string, DayType>;
  holidayNames?: Record<string, string>;
}

export interface DayPay {
  date: string;
  name: string | null;
  type: DayType;
  multiplier: number;
  dailyBase: number;
  pay: number;
}

export interface PaySummary {
  totalDays: number;
  legalDays: number;
  restDays: number;
  workDays: number;
  dailyBase: number;
  totalPay: number;
}

export interface PayResult {
  summary: PaySummary;
  breakdown: DayPay[];
  rulesApplied: string[];
}

export interface Almanac {
  date: string;
  lunarYear: string | null;
  lunarMonth: number | null;
  lunarDay: number | null;
  monthZh: string | null;
  dayZh: string | null;
  ganzhiYear: string | null;
  ganzhiMonth: string | null;
  ganzhiDay: string | null;
  yi: string[];
  ji: string[];
  chong: string | null;
  xingxiu: string | null;
  jishen: string[];
  xiongshen: string[];
  caiShen: string | null;
  xiShen: string | null;
  fuShen: string | null;
  pengzu: { gan: string; zhi: string } | Record<string, never>;
  source: 'computed' | 'manual';
}

export interface Horoscope {
  date: string;
  sign: string;
  overall: number;
  love: number;
  career: number;
  wealth: number;
  health: number;
  overallText: string | null;
  loveText: string | null;
  careerText: string | null;
  wealthText: string | null;
  healthText: string | null;
  luckyColor: string | null;
  luckyNumber: number | null;
  source: 'computed' | 'manual';
}

export interface ZodiacSign {
  sign: string;
  nameZh: string;
  nameEn: string;
  dateFrom: string;
  dateTo: string;
  element: string;
}

export interface HolidaysMeta {
  id: string;
  nameZh: string;
  nameEn: string | null;
  description: string | null;
  origin: string | null;
  customs: string[];
  taboos: string[];
  food: string | null;
  greeting: string | null;
}

/**
 * 十二星座的规范顺序与中文名。摩羯在最前，与 data-ingest 的生成顺序一致。
 * 放在 shared 里是因为 data-ingest 和 web 都要用，而 data-ingest 不在 web 的依赖图里。
 */
export const ZODIAC_SIGNS = [
  { sign: 'capricorn', nameZh: '摩羯' },
  { sign: 'aquarius', nameZh: '水瓶' },
  { sign: 'pisces', nameZh: '双鱼' },
  { sign: 'aries', nameZh: '白羊' },
  { sign: 'taurus', nameZh: '金牛' },
  { sign: 'gemini', nameZh: '双子' },
  { sign: 'cancer', nameZh: '巨蟹' },
  { sign: 'leo', nameZh: '狮子' },
  { sign: 'virgo', nameZh: '处女' },
  { sign: 'libra', nameZh: '天秤' },
  { sign: 'scorpio', nameZh: '天蝎' },
  { sign: 'sagittarius', nameZh: '射手' },
] as const satisfies ReadonlyArray<{ sign: string; nameZh: string }>;

export const ZODIAC_SIGN_SLUGS: ReadonlyArray<string> = ZODIAC_SIGNS.map((z) => z.sign);

export function isValidZodiacSign(slug: string): boolean {
  return ZODIAC_SIGN_SLUGS.includes(slug);
}
