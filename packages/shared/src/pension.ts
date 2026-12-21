import type { PensionGender, PensionInput, PensionResult, StatutoryRetirement } from './types.js';

/**
 * 退休金（基本养老金）计算内核。
 *
 * ## 依据
 *
 * | 内容 | 依据 |
 * |------|------|
 * | 基础养老金、个人账户养老金公式 | 《国务院关于完善企业职工基本养老保险制度的决定》（国发〔2005〕38 号） |
 * | 计发月数表 | 国发〔2005〕38 号 附件 1 |
 * | 渐进式延迟法定退休年龄 | 《全国人民代表大会常务委员会关于实施渐进式延迟法定退休年龄的决定》（2024-09-13 通过，2025-01-01 施行） |
 * | 最低缴费年限 15 年 → 20 年 | 同上决定第二条（2030 年起每年提高 6 个月） |
 *
 * ## 口径声明
 *
 * - 只算**城镇职工基本养老保险**。城乡居民养老保险是另一套计发办法，不在此列。
 * - 采用**统一办法**（无过渡性养老金）作为基础；有视同缴费年限的"中人"
 *   额外叠加过渡性养老金。
 * - 社平工资、计发基数、个人账户记账利率都随年度变动，本模块用**用户输入的
 *   退休时数值**计算，不做未来预测。
 */

/**
 * 计发月数表（国发〔2005〕38 号 附件 1）。
 *
 * 退休年龄越大，计发月数越小，个人账户养老金月标准越高。
 * 低于 40 周岁按 233 个月、高于 70 周岁按 56 个月。
 */
export const RETIREMENT_MONTHS: Readonly<Record<number, number>> = {
  40: 233,
  41: 230,
  42: 226,
  43: 223,
  44: 220,
  45: 216,
  46: 212,
  47: 207,
  48: 204,
  49: 199,
  50: 195,
  51: 190,
  52: 185,
  53: 180,
  54: 175,
  55: 170,
  56: 164,
  57: 158,
  58: 152,
  59: 145,
  60: 139,
  61: 132,
  62: 125,
  63: 117,
  64: 109,
  65: 101,
  66: 93,
  67: 84,
  68: 75,
  69: 65,
  70: 56,
};

/** 计发月数的下限（低于 40 周岁）。 */
export const MIN_MONTHS = RETIREMENT_MONTHS[40] as number;
/** 计发月数的上限（高于 70 周岁）。 */
export const MAX_MONTHS = RETIREMENT_MONTHS[70] as number;

/** 延迟退休的三个政策分组。 */
interface DelayRule {
  /** 原法定退休年龄（月）。 */
  originalAgeMonths: number;
  /** 政策基准出生年月（`YYYY-MM`）。 */
  baseYear: number;
  baseMonth: number;
  /** 每 N 个月出生区间，延迟 1 个月。 */
  stepMonths: number;
  /** 最大延迟月数。 */
  maxDelayMonths: number;
  /** 政策说明。 */
  label: string;
}

const DELAY_RULES: Record<PensionGender, DelayRule> = {
  male: {
    originalAgeMonths: 60 * 12,
    baseYear: 1965,
    baseMonth: 1,
    stepMonths: 4,
    maxDelayMonths: 36,
    label: '男职工：每四个月延迟一个月，逐步延迟至 63 周岁',
  },
  female55: {
    originalAgeMonths: 55 * 12,
    baseYear: 1970,
    baseMonth: 1,
    stepMonths: 4,
    maxDelayMonths: 36,
    label: '原法定退休年龄 55 周岁的女职工：每四个月延迟一个月，逐步延迟至 58 周岁',
  },
  female50: {
    originalAgeMonths: 50 * 12,
    baseYear: 1975,
    baseMonth: 1,
    stepMonths: 2,
    maxDelayMonths: 60,
    label: '原法定退休年龄 50 周岁的女职工：每两个月延迟一个月，逐步延迟至 55 周岁',
  },
};

/**
 * 按渐进式延迟政策，推算法定退休年龄与退休年月。
 *
 * 算法（与人社部发布的对照表一致）：
 * 以政策基准出生年月为起点，每 `stepMonths` 个出生区间延迟 1 个月，
 * 最多延迟 `maxDelayMonths`。
 *
 * 例（男职工）：1965 年 1–4 月出生 → 延迟 1 个月 → 60 周岁 1 个月；
 * 1976 年 9 月起出生 → 延迟 36 个月 → 63 周岁。
 */
export function statutoryRetirement(
  birthYear: number,
  birthMonth: number,
  gender: PensionGender,
): StatutoryRetirement {
  const rule = DELAY_RULES[gender];
  const offset =
    (birthYear - rule.baseYear) * 12 + (birthMonth - rule.baseMonth);

  let delayMonths = 0;
  if (offset >= 0) {
    delayMonths = Math.min(rule.maxDelayMonths, Math.floor(offset / rule.stepMonths) + 1);
  }

  const retirementAgeMonths = rule.originalAgeMonths + delayMonths;
  const totalMonths = birthYear * 12 + (birthMonth - 1) + retirementAgeMonths;
  const retirementYear = Math.floor(totalMonths / 12);
  const retirementMonth = (totalMonths % 12) + 1;

  return {
    gender,
    originalAgeMonths: rule.originalAgeMonths,
    retirementAgeMonths,
    delayMonths,
    retirementYear,
    retirementMonth,
    retirementAge: retirementAgeMonths / 12,
    policyLabel: rule.label,
  };
}

/**
 * 领取基本养老金的最低缴费年限。
 *
 * 2030 年起由 15 年逐步提高至 20 年，每年提高 6 个月；
 * 2030 年退休需满 15 年 6 个月，2039 年起需满 20 年。
 */
export function minimumContributionYears(retirementYear: number): number {
  if (retirementYear < 2030) return 15;
  if (retirementYear > 2039) return 20;
  return 15.5 + (retirementYear - 2030) * 0.5;
}

/**
 * 计发月数。
 *
 * 按退休年龄查表，采取**进一法**——50 周岁零 1 个月退休按 51 周岁取；
 * 低于 40 周岁按 233 个月、高于 70 周岁按 56 个月。
 */
export function retirementMonths(ageMonths: number): number {
  const ageYears = Math.ceil(ageMonths / 12);
  if (ageYears <= 40) return MIN_MONTHS;
  if (ageYears >= 70) return MAX_MONTHS;
  return RETIREMENT_MONTHS[ageYears] ?? MAX_MONTHS;
}

/**
 * 退休时个人账户储存额（含复利利息）。
 *
 * 每年计入 = 月缴费基数 × 8% × 12，采用**标准年金终值复利公式**：
 * FV = annual × ((1 + r)^N - 1) / r × (1 + r / 2)
 * （乘以 `1 + r / 2` 近似按月/年中均匀缴存计息；r = 0 时退化为本金之和）。
 * 原先使用的 `annual * N * (1 + r)^(N/2)` 粗略近似在长周期或高利率下会严重低估复利。
 */
export function accountBalance(
  contributionBase: number,
  contributionYears: number,
  accountRatePercent: number,
): number {
  if (contributionYears <= 0 || contributionBase <= 0) return 0;
  const annual = contributionBase * 0.08 * 12;
  const rate = accountRatePercent / 100;
  if (rate <= 0) {
    return annual * contributionYears;
  }
  return annual * ((Math.pow(1 + rate, contributionYears) - 1) / rate) * (1 + rate / 2);
}

/**
 * 计算退休金。
 *
 * 公式（国发〔2005〕38 号）：
 * - 基础养老金 = 计发基数 × (1 + 平均缴费工资指数) ÷ 2 × 缴费年限 × 1%
 * - 个人账户养老金 = 个人账户储存额 ÷ 计发月数
 * - 过渡性养老金（中人）= (领取时计发基数 + 本人指数化平均缴费工资) ÷ 2 × 视同缴费年限 × 1%
 */
export function calculatePension(input: PensionInput): PensionResult {
  const statutory = statutoryRetirement(input.birthYear, input.birthMonth, input.gender);

  // 退休年月：用户指定的优先（支持弹性提前/延迟退休），否则用法定退休年月。
  const retirementYear = input.retirementYear ?? statutory.retirementYear;
  const retirementMonth = input.retirementMonth ?? statutory.retirementMonth;

  const startTotal = input.startYear * 12 + (input.startMonth - 1);
  const retirementTotal = retirementYear * 12 + (retirementMonth - 1);
  const contributionYears = Math.max(0, (retirementTotal - startTotal) / 12);

  const ageMonthsAtRetirement = retirementTotal - (input.birthYear * 12 + (input.birthMonth - 1));
  const ageYears = Math.ceil(ageMonthsAtRetirement / 12);
  const months = retirementMonths(ageMonthsAtRetirement);

  const basePension =
    (input.wageBase * (1 + input.contributionIndex)) / 2 * contributionYears * 0.01;

  const balance = accountBalance(
    input.contributionBase,
    contributionYears,
    input.accountRate,
  );
  const accountPension = balance / months;

  const deemedYears = input.deemedYears ?? 0;
  // 本人指数化月平均缴费工资 = 退休时当地计发基数 × 平均缴费工资指数
  const indexedWage = input.indexedWage ?? input.wageBase * input.contributionIndex;
  const transitionCoeff = input.transitionCoeff ?? 0.01;
  const transitionalPension =
    deemedYears > 0
      ? ((input.wageBase + indexedWage) / 2) * deemedYears * transitionCoeff
      : 0;

  const totalMonthly = basePension + accountPension + transitionalPension;
  const replacementRate =
    input.contributionBase > 0 ? totalMonthly / input.contributionBase : 0;

  const minYears = minimumContributionYears(retirementYear);

  return {
    statutory,
    retirementYear,
    retirementMonth,
    contributionYears: round2(contributionYears),
    retirementMonths: months,
    accountBalance: round2(balance),
    basePension: round2(basePension),
    accountPension: round2(accountPension),
    transitionalPension: round2(transitionalPension),
    totalMonthly: round2(totalMonthly),
    totalAnnual: round2(totalMonthly * 12),
    replacementRate: round4(replacementRate),
    minContributionYears: minYears,
    meetsMinimum: contributionYears >= minYears,
    rules: buildRules(months, ageYears, minYears, deemedYears),
  };
}

/** 计算依据的条款说明——结果卡片要能让人核对，而不是给一个数字了事。 */
function buildRules(
  months: number,
  ageYears: number,
  minYears: number,
  deemedYears: number,
): string[] {
  const rules = [
    '基础养老金 = 退休时计发基数 × (1 + 平均缴费工资指数) ÷ 2 × 缴费年限 × 1%（国发〔2005〕38 号）',
    `个人账户养老金 = 个人账户储存额 ÷ 计发月数（${months} 个月，退休年龄 ${ageYears} 周岁档）`,
    '个人账户每年计入 = 缴费基数 × 8%，按年复利，缴费按年中计息估算',
  ];
  if (deemedYears > 0) {
    rules.push(
      '过渡性养老金 = (领取时计发基数 + 本人指数化平均缴费工资) ÷ 2 × 视同缴费年限 × 1%（"中人"适用）',
    );
  }
  rules.push(
    `按月领取基本养老金的最低缴费年限：${minYears} 年${
      minYears > 15 ? '（2030 年起逐年提高）' : ''
    }`,
  );
  return rules;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
