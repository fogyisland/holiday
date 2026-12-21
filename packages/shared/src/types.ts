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
 * 商务咨询线索。
 *
 * 来自站点「联系我们」表单。字段刻意保持最少——只要能回复就行，
 * 收集用不上的个人信息对访客是负担，对站点是风险。
 */
export interface Lead {
  id: string;
  /** 入库时间（本地时间，`YYYY-MM-DD HH:mm:ss`）。 */
  createdAt: string;
  name: string;
  email: string;
  company: string | null;
  phone: string | null;
  /** 团队规模，如「1-20 人」。 */
  companySize: string | null;
  /** 意向套餐，如 'pro'。 */
  plan: string | null;
  message: string;
  /** 线索来源，默认 'web'。 */
  source: string;
  /** 处理状态，默认 'new'。 */
  status: string;
}

/* ------------------------------------------------------------------ *
 * 人事排班
 * ------------------------------------------------------------------ */

/** 员工。 */
export interface StaffMember {
  id: string;
  name: string;
  role?: string;
  /** 不能上班的日期。 */
  unavailableDates?: string[];
  /** 每周固定休息的星期（0 = 周日）。 */
  weeklyRestDays?: number[];
  /** 最大连续上班天数。 */
  maxConsecutiveDays?: number;
  /** 每周至少休息几天。 */
  minRestDaysPerWeek?: number;
  /** 每月最多上班天数。 */
  maxWorkDaysPerMonth?: number;
  /** 能上的班次 id；不填表示都能上。 */
  availableShifts?: string[];
}

/** 班次。 */
export interface ShiftDef {
  id: string;
  name: string;
  start: string;
  end: string;
}

/** 某天的排班需求。 */
export interface DayRequirement {
  date: string;
  /** 班次 id → 需要人数。 */
  needs: Record<string, number>;
}

/** 排班条件。 */
export interface ScheduleConstraints {
  holidays?: string[];
  makeupWorkdays?: string[];
  allowHolidayWork?: boolean;
  preferConsecutive?: boolean;
  minWorkDaysPerMonth?: number;
  /** 一个人一天最多上几个班（默认 1）。 */
  maxShiftsPerDay?: number;
}

/** 排班输入。 */
export interface ScheduleInput {
  month: string;
  staff: StaffMember[];
  shifts: ShiftDef[];
  requirements?: DayRequirement[];
  constraints?: ScheduleConstraints;
}

/** 一条排班结果。 */
export interface ScheduleAssignment {
  date: string;
  shiftId: string;
  staffId: string;
}

/** 某人的排班汇总。 */
export interface StaffSummary {
  staffId: string;
  name: string;
  role: string | null;
  workDays: number;
  restDays: number;
  byShift: Record<string, number>;
  weekendWorkDays: number;
  holidayWorkDays: number;
}

/** 排班缺口。 */
export interface ScheduleShortage {
  date: string;
  shiftId: string;
  missing: number;
}

/** 排班违规。 */
export interface ScheduleViolation {
  staffId: string;
  date: string;
  reason: string;
}

/** 排班结果。 */
export interface ScheduleResult {
  assignments: ScheduleAssignment[];
  summary: StaffSummary[];
  shortages: ScheduleShortage[];
  violations: ScheduleViolation[];
  warnings: string[];
}

/* ------------------------------------------------------------------ *
 * 排课
 * ------------------------------------------------------------------ */

/** 一个班。 */
export interface TimetableClass {
  id: string;
  name: string;
  grade: number;
  /** 每周课时需求：科目 id → 节数。 */
  weeklyHours: Record<string, number>;
}

/** 一位教师。 */
export interface TimetableTeacher {
  id: string;
  name: string;
  /** 能教的科目 id。 */
  subjects: string[];
  unavailableDates?: string[];
}

/** 一个节次。 */
export interface TimetablePeriod {
  index: number;
  label: string;
  slot: 'morning' | 'afternoon' | 'evening';
}

/** 排课输入。 */
export interface SemesterTimetableInput {
  startDate: string;
  endDate: string;
  weekdays: number[];
  periods: TimetablePeriod[];
  classes: TimetableClass[];
  teachers?: TimetableTeacher[];
  noClassDates?: string[];
  maxPeriodsPerDay?: number;
  allowConsecutiveSameSubject?: boolean;
  maxConsecutiveSameSubject?: number;
}

/** 排课结果。 */
export interface TimetableResult {
  grid: Record<string, Record<string, Record<string, string>>>;
  scheduled: Record<string, Record<string, number>>;
  required: Record<string, Record<string, number>>;
  issues: Array<{
    type: 'unscheduled' | 'teacher-conflict' | 'daily-limit' | 'consecutive';
    classId?: string;
    teacherId?: string;
    date?: string;
    message: string;
  }>;
  stats: {
    teachingDays: number;
    totalLessons: number;
    scheduledLessons: number;
    unscheduled: number;
    teacherConflicts: number;
  };
}

/** 课程目录里的一门课。 */
export interface CurriculumSubject {
  id: string;
  name: string;
  /** 学段：primary 小学 / junior 初中 / senior 高中。 */
  stage: 'primary' | 'junior' | 'senior';
  /** 适用年级区间 [最小, 最大]。 */
  grades: [number, number];
  /** 官方课时比例区间（占总课时百分比）；官方未公布的科目为 null。 */
  ratioRange: [number, number] | null;
  /** 每周课时的**参考值**（按比例区间推算），可在页面上改。 */
  defaultWeeklyHours: number;
  /** 依据说明。 */
  source: string;
}

/* ------------------------------------------------------------------ *
 * 退休金（基本养老金）计算
 * ------------------------------------------------------------------ */

/** 延迟退休政策下的三个分组。 */
export type PensionGender = 'male' | 'female50' | 'female55';

/** 法定退休年龄与退休年月。 */
export interface StatutoryRetirement {
  gender: PensionGender;
  /** 原法定退休年龄（月数）：男 720、女55 660、女50 600。 */
  originalAgeMonths: number;
  /** 改革后的法定退休年龄（月数，含延迟月数）。 */
  retirementAgeMonths: number;
  /** 延迟月数。 */
  delayMonths: number;
  /** 法定退休年月 `YYYY`。 */
  retirementYear: number;
  /** 法定退休月份 1–12。 */
  retirementMonth: number;
  /** 法定退休年龄（含小数，如 60.0833 表示 60 周岁 1 个月）。 */
  retirementAge: number;
  /** 该分组的政策说明。 */
  policyLabel: string;
}

/** 退休金计算的输入。 */
export interface PensionInput {
  gender: PensionGender;
  /** 出生年。 */
  birthYear: number;
  /** 出生月 1–12。 */
  birthMonth: number;
  /** 参加工作（开始缴费）年。 */
  startYear: number;
  /** 参加工作（开始缴费）月 1–12。 */
  startMonth: number;
  /** 实际退休年；不给则取法定退休年。 */
  retirementYear?: number;
  /** 实际退休月；不给则取法定退休月。 */
  retirementMonth?: number;
  /** 月缴费基数（元）。 */
  contributionBase: number;
  /** 退休时当地计发基数（元/月）。 */
  wageBase: number;
  /** 平均缴费工资指数（0.6–3）。 */
  contributionIndex: number;
  /** 个人账户记账利率（%，如 3 表示 3%）。 */
  accountRate: number;
  /** 视同缴费年限（年），"中人"过渡性养老金用。 */
  deemedYears?: number;
  /** 本人指数化平均缴费工资（过渡性养老金用）。 */
  indexedWage?: number;
  /** 过渡性养老金过渡系数（各省常见 0.01–0.014，默认 0.01）。 */
  transitionCoeff?: number;
}

/** 退休金计算的结果。 */
export interface PensionResult {
  statutory: StatutoryRetirement;
  /** 实际退休年。 */
  retirementYear: number;
  /** 实际退休月。 */
  retirementMonth: number;
  /** 缴费年限（年）。 */
  contributionYears: number;
  /** 计发月数。 */
  retirementMonths: number;
  /** 退休时个人账户储存额（元）。 */
  accountBalance: number;
  /** 基础养老金（元/月）。 */
  basePension: number;
  /** 个人账户养老金（元/月）。 */
  accountPension: number;
  /** 过渡性养老金（元/月）。 */
  transitionalPension: number;
  /** 月养老金合计（元）。 */
  totalMonthly: number;
  /** 年养老金合计（元）。 */
  totalAnnual: number;
  /** 养老金替代率（养老金 ÷ 缴费基数）。 */
  replacementRate: number;
  /** 当年适用的最低缴费年限。 */
  minContributionYears: number;
  /** 缴费年限是否达到最低要求。 */
  meetsMinimum: boolean;
  /** 计算依据的条款说明。 */
  rules: string[];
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

/* ------------------------------------------------------------------ *
 * 用户、Token 审批制、系统设置与审计日志
 * ------------------------------------------------------------------ */

export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'disabled';
export type TokenKind = 'api' | 'mcp' | 'both';
export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type TokenStatus = 'active' | 'revoked';

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface UserRecord extends PublicUser {
  passwordHash: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface TokenApplication {
  id: string;
  userId: string;
  username?: string;
  email?: string;
  kind: TokenKind;
  name: string;
  purpose: string;
  requestedRateLimit: number;
  status: ApplicationStatus;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface ApiTokenInfo {
  id: string;
  tokenPrefix: string;
  userId: string;
  username?: string;
  applicationId: string | null;
  kind: TokenKind;
  name: string;
  rateLimit: number;
  status: TokenStatus;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
}

export interface ApiTokenRecord extends ApiTokenInfo {
  tokenHash: string;
}

export interface SystemSettingEntry {
  key: string;
  value: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface SystemSettings {
  initialized: boolean;
  siteName: string;
  siteDescription: string;
  /**
   * 维护模式：站点对访客显示「维护中」，但 API 照常可用。
   * 平台标配——出故障时需要有个「先挡住流量」的开关。
   */
  maintenanceMode: boolean;
  /** 维护模式时显示的公告（纯文本，不渲染 Markdown）。 */
  maintenanceNotice: string;
  /** 页脚附加说明（备案号、联系方式等）。 */
  footerNote: string;
  allowRegistration: boolean;
  requireTokenForMcp: boolean;
  anonymousRateLimit: number;
  keyedRateLimit: number;
  proxyAllowHosts: string[];
  govCnEnabled: boolean;
  defaultYears: number[];
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  initialized: false,
  siteName: '节假日',
  siteDescription: '免费开源的中国节假日、黄历、万年历与薪酬计算数据服务',
  maintenanceMode: false,
  maintenanceNotice: '站点正在维护，预计很快恢复。',
  footerNote: '',
  allowRegistration: true,
  /**
   * MCP Token 审批门禁默认**开启**。
   *
   * 为什么默认开：MCP 暴露了 `generate_timetable`、`generate_shift_schedule`
   * 这类纯计算型工具，单次开销比读接口大一个量级；匿名开放等于把 CPU
   * 摆在公网上任人调用。限流能挡住单 IP 的洪水，挡不住分布式。
   *
   * 想要「填个 URL 就能用」的宽松体验，初始化向导里取消勾选即可，
   * 或事后在后台设置里改。
   */
  requireTokenForMcp: true,
  anonymousRateLimit: 120,
  keyedRateLimit: 600,
  proxyAllowHosts: ['www.gov.cn', 'gov.cn', 'sousuo.www.gov.cn', 'www.moe.gov.cn', 'moe.gov.cn'],
  govCnEnabled: true,
  defaultYears: [2025, 2026, 2027],
};

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  detail: string | null;
  createdAt: string;
}

/**
 * 后台「会话管理」列表里的一条活跃会话。
 *
 * 会话令牌在库里存的是**哈希**，这里也只给出哈希前缀 ——
 * 管理员需要的是「谁在哪台设备上登录着」，不是令牌本身。
 */
export interface SessionInfo {
  /** 会话标识（令牌哈希的前 12 位），用于吊销。 */
  id: string;
  userId: string;
  username: string | null;
  email: string | null;
  createdAt: string;
  expiresAt: string;
}

/** 用户列表的筛选与分页参数。 */
export interface UserQuery {
  /** 按用户名 / 邮箱模糊搜索。 */
  q?: string | null;
  role?: string | null;
  status?: string | null;
  limit?: number;
  offset?: number;
}

/** 审计日志的筛选与分页参数。 */
export interface AuditQuery {
  /** 按动作精确匹配（如 `user.status`）。 */
  action?: string | null;
  /** 按操作人模糊匹配。 */
  actor?: string | null;
  /** 起始时间（含），ISO 字符串。 */
  from?: string | null;
  /** 结束时间（含），ISO 字符串。 */
  to?: string | null;
  limit?: number;
  offset?: number;
}

/** 省/市基本养老金计发基数与过渡系数配置。 */
export interface PensionBase {
  regionCode: string;
  regionName: string;
  year: number;
  wageBase: number;
  transitionCoeff: number;
  source: 'official' | 'reference' | 'manual';
  sourceUrl: string | null;
  note: string | null;
  updatedAt: string;
}

export type UserRecordKind = 'pay' | 'pension' | 'schedule' | 'timetable' | 'subjects';

/** 登录用户保存的工具查询/测算记录。 */
export interface UserSavedRecord {
  id: string;
  userId: string;
  kind: UserRecordKind;
  title: string;
  inputJson: string;
  resultJson: string;
  createdAt: string;
}
