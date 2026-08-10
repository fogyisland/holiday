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
