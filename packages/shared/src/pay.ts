import type { PayInput, PayResult, DayPay, PaySummary, DayType } from './types.js';
import { dateRange } from './date.js';

const MONTHLY_DIVISOR = 21.75;
const DAILY_HOURS = 8;

const RULES = [
  '用人单位安排加班的，应当支付不低于工资的 300% 的工资报酬（《劳动法》第 44 条）',
  '休息日安排劳动者工作又不能安排补休的，支付不低于工资的 200% 的工资报酬',
  '法定节假日加班，无论是否安排补休，均按 3 倍计算',
  '月计薪天数 = (365 - 104) / 12 = 21.75 天',
];

export function calculatePay(input: PayInput): PayResult {
  const dailyBase = computeDailyBase(input.baseSalary, input.salaryPeriod);
  const dates = dateRange(input.startDate, input.endDate);
  const breakdown: DayPay[] = [];
  const counts = { legal: 0, rest: 0, work: 0 };

  for (const date of dates) {
    const type = input.dayOverrides?.[date] ?? defaultType(date);
    const multiplier = type === 'legal' ? 3 : type === 'rest' ? 2 : 1;
    const pay = round2(dailyBase * multiplier);
    breakdown.push({
      date,
      name: input.holidayNames?.[date] ?? null,
      type,
      multiplier,
      dailyBase,
      pay,
    });
    counts[type]++;
  }

  const summary: PaySummary = {
    totalDays: dates.length,
    legalDays: counts.legal,
    restDays: counts.rest,
    workDays: counts.work,
    dailyBase,
    totalPay: round2(breakdown.reduce((sum, d) => sum + d.pay, 0)),
  };

  return { summary, breakdown, rulesApplied: RULES };
}

function computeDailyBase(baseSalary: number, period: 'monthly' | 'daily' | 'hourly'): number {
  if (period === 'monthly') return round2(baseSalary / MONTHLY_DIVISOR);
  if (period === 'daily') return baseSalary;
  return round2(baseSalary * DAILY_HOURS);
}

function defaultType(date: string): DayType {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay();
  return day === 0 || day === 6 ? 'rest' : 'work';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
