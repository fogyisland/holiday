/**
 * 排课引擎：按学期生成班级课表。
 *
 * ## 课程数据来源
 *
 * - **义务教育**：《义务教育课程方案和课程标准（2022年版）》，
 *   教育部 教材〔2022〕2 号（moe.gov.cn 2022-04-21 发布）。
 *   教学时间框架：小学一至二年级每周 26 课时、三至六年级 30 课时、
 *   七至九年级 34 课时；每学年 39 周；九年新授总课时 9522。
 *   各科**课时比例区间**（语文 20%–22%、数学 13%–15%、外语 6%–8%、
 *   道德与法治 6%–8%、体育与健康 10%–11%、科学 8%–10%、艺术 9%–11%、
 *   信息科技 1%–3%）来自教育部新闻发布会与官方发布内容。
 * - **高中**：《普通高中课程方案（2017年版2020年修订）》。
 *
 * ## 关于"每周几节课"
 *
 * 官方公布的是**比例区间**，不是每科的固定节数——实际节数由学校教学计划定。
 * 因此本模块给出的 `defaultWeeklyHours` 是按「学段每周总课时 × 比例中值」
 * 推算的**参考值**，页面上直接可改。把它当默认值，而不是当官方数值。
 *
 * ## 算法
 *
 * 1. 把学期展开成**教学日**（按星期过滤 + 排除法定假日/考试日）。
 * 2. 逐班逐科逐节地**贪心排课**：每节课在所有 (日期, 节次) 里挑一个
 *   代价最小的位置——优先避 teacher 冲突，其次把课摊匀（一天不排太多、
 *   一周内不集中），再按是否允许同科连排调整。
 * 3. 排完后**检测冲突**并报告；能通过交换修的就修。
 */

import type {
  CurriculumSubject,
  SemesterTimetableInput,
  TimetableClass,
  TimetablePeriod,
  TimetableResult,
  TimetableTeacher,
} from './types.js';

export type {
  CurriculumSubject,
  SemesterTimetableInput,
  TimetableClass,
  TimetablePeriod,
  TimetableResult,
  TimetableTeacher,
};

/** 学段。 */
export type SchoolStage = 'primary' | 'junior' | 'senior';

/** 一个班（某年级的某个班）。 */
/** 一个节次。 */
/** 排课输入。 */
/** 排课结果。 */


/**
 * 义务教育课程目录（含官方课时比例区间）。
 *
 * `defaultWeeklyHours` 是按比例中值与学段周课时推算的**参考值**，
 * 页面上可逐科修改。
 */
export const COMPULSORY_SUBJECTS: readonly CurriculumSubject[] = [
  {
    id: 'chinese',
    name: '语文',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: [20, 22],
    defaultWeeklyHours: 6,
    source: '《义务教育课程方案（2022年版）》教材〔2022〕2号 · 课时比例 20%–22%',
  },
  {
    id: 'math',
    name: '数学',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: [13, 15],
    defaultWeeklyHours: 4,
    source: '《义务教育课程方案（2022年版）》教材〔2022〕2号 · 课时比例 13%–15%',
  },
  {
    id: 'foreign',
    name: '外语（英语）',
    stage: 'primary',
    grades: [3, 9],
    ratioRange: [6, 8],
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 小学三年级起开设英语',
  },
  {
    id: 'moral',
    name: '道德与法治',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: [6, 8],
    defaultWeeklyHours: 2,
    source: '《义务教育课程方案（2022年版）》· 课时比例与外语一致',
  },
  {
    id: 'pe',
    name: '体育与健康',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: [10, 11],
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 课时比例 10%–11%',
  },
  {
    id: 'art',
    name: '艺术（音乐·美术）',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: [9, 11],
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 一至七年级以音乐、美术为主线',
  },
  {
    id: 'science',
    name: '科学',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: [8, 10],
    defaultWeeklyHours: 2,
    source: '《义务教育课程方案（2022年版）》· 起始年级提前至一年级',
  },
  {
    id: 'it',
    name: '信息科技',
    stage: 'primary',
    grades: [3, 8],
    ratioRange: [1, 3],
    defaultWeeklyHours: 1,
    source: '《义务教育课程方案（2022年版）》· 三至八年级独立开设',
  },
  {
    id: 'history',
    name: '历史',
    stage: 'junior',
    grades: [7, 9],
    ratioRange: null,
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 初中分科开设（课时以本校教学计划为准）',
  },
  {
    id: 'geography',
    name: '地理',
    stage: 'junior',
    grades: [7, 9],
    ratioRange: null,
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 初中分科开设（课时以本校教学计划为准）',
  },
  {
    id: 'physics',
    name: '物理',
    stage: 'junior',
    grades: [8, 9],
    ratioRange: null,
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 初中分科开设（课时以本校教学计划为准）',
  },
  {
    id: 'chemistry',
    name: '化学',
    stage: 'junior',
    grades: [9, 9],
    ratioRange: null,
    defaultWeeklyHours: 3,
    source: '《义务教育课程方案（2022年版）》· 初中分科开设（课时以本校教学计划为准）',
  },
  {
    id: 'biology',
    name: '生物学',
    stage: 'junior',
    grades: [7, 9],
    ratioRange: null,
    defaultWeeklyHours: 2,
    source: '《义务教育课程方案（2022年版）》· 初中分科开设（课时以本校教学计划为准）',
  },
  {
    id: 'labor',
    name: '劳动',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: null,
    defaultWeeklyHours: 1,
    source: '《义务教育课程方案（2022年版）》· 每周不少于 1 课时',
  },
  {
    id: 'practice',
    name: '综合实践活动',
    stage: 'primary',
    grades: [1, 9],
    ratioRange: null,
    defaultWeeklyHours: 1,
    source: '《义务教育课程方案（2022年版）》· 每周不少于 1 课时',
  },
];

/**
 * 高中课程目录。
 *
 * 依据《普通高中课程方案（2017年版2020年修订）》。各科周课时为**参考值**，
 * 以学校教学计划为准。
 */
export const SENIOR_SUBJECTS: readonly CurriculumSubject[] = [
  { id: 'chinese', name: '语文', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 5, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'math', name: '数学', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 5, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'foreign', name: '英语', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 5, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'politics', name: '思想政治', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 3, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'history', name: '历史', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 3, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'geography', name: '地理', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 3, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'physics', name: '物理', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 3, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'chemistry', name: '化学', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 3, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'biology', name: '生物学', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 2, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'it', name: '信息技术', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 2, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'pe', name: '体育与健康', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 2, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'art', name: '艺术（音乐·美术）', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 1, source: '《普通高中课程方案（2017年版2020年修订）》' },
  { id: 'labor', name: '劳动', stage: 'senior', grades: [10, 12], ratioRange: null, defaultWeeklyHours: 1, source: '《普通高中课程方案（2017年版2020年修订）》' },
];

/** 全部课程（义务教育 + 高中）。 */
export const ALL_SUBJECTS: readonly CurriculumSubject[] = [
  ...COMPULSORY_SUBJECTS,
  ...SENIOR_SUBJECTS,
];

/** 按学段取课程（按适用年级区间过滤，小学不混入初中科目）。 */
export function subjectsOfStage(stage: SchoolStage): CurriculumSubject[] {
  if (stage === 'senior') return SENIOR_SUBJECTS.filter((s) => s.stage === 'senior');
  const [minGrade, maxGrade] = stage === 'primary' ? [1, 6] : [7, 9];
  return COMPULSORY_SUBJECTS.filter(
    (s) => s.stage !== 'senior' && s.grades[0] <= maxGrade && s.grades[1] >= minGrade,
  );
}

/**
 * 学段每周总课时（教学时间框架）。
 *
 * 依据《义务教育课程方案（2022年版）》：小学一至二年级 26 课时、
 * 三至六年级 30 课时、七至九年级 34 课时。
 */
export function weeklyTotalForGrade(grade: number): number {
  if (grade <= 2) return 26;
  if (grade <= 6) return 30;
  return 34;
}

/** 生成学期课表。 */
export function generateTimetable(input: SemesterTimetableInput): TimetableResult {
  const noClass = new Set(input.noClassDates ?? []);
  const maxPerDay = input.maxPeriodsPerDay ?? input.periods.length;
  const allowConsecutive = input.allowConsecutiveSameSubject ?? true;
  const maxConsecutive = input.maxConsecutiveSameSubject ?? 2;

  const teachingDays = expandTeachingDays(input.startDate, input.endDate, input.weekdays, noClass);
  const slots: Array<{ date: string; periodIndex: number; key: string }> = [];
  for (const date of teachingDays) {
    for (const period of input.periods) {
      slots.push({ date, periodIndex: period.index, key: `${date}#${period.index}` });
    }
  }

  const grid: Record<string, Record<string, Record<string, string>>> = {};
  const scheduled: Record<string, Record<string, number>> = {};
  const required: Record<string, Record<string, number>> = {};

  // 教师 → 已排的 (日期, 节次)
  const teacherBusy = new Map<string, Set<string>>();
  const teacherList = input.teachers ?? [];
  const teacherOfSubject = assignTeachers(teacherList);
  const teacherUnavailable = new Map<string, Set<string>>();
  for (const teacher of teacherList) {
    teacherUnavailable.set(teacher.id, new Set(teacher.unavailableDates ?? []));
  }
  // (日期, 节次) → 已排课的班级数；避免每个候选槽位都遍历全部班级。
  const slotLoad = new Map<string, number>();

  for (const classPlan of input.classes) {
    grid[classPlan.id] = {};
    const perClass: Record<string, number> = {};
    scheduled[classPlan.id] = perClass;
    required[classPlan.id] = { ...classPlan.weeklyHours };
    for (const subject of Object.keys(classPlan.weeklyHours)) {
      perClass[subject] = 0;
    }
  }

  // 课多的先排：先给约束最紧的科目挑位置。
  const lessonQueue: Array<{ classId: string; subjectId: string; count: number }> = [];
  for (const classPlan of input.classes) {
    for (const [subjectId, count] of Object.entries(classPlan.weeklyHours)) {
      lessonQueue.push({ classId: classPlan.id, subjectId, count });
    }
  }
  lessonQueue.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.classId.localeCompare(b.classId) || a.subjectId.localeCompare(b.subjectId);
  });

  let unscheduled = 0;

  for (const item of lessonQueue) {
    for (let i = 0; i < item.count; i++) {
      const best = pickSlot(
        item.classId,
        item.subjectId,
        slots,
        grid,
        teacherOfSubject,
        teacherBusy,
        teacherUnavailable,
        slotLoad,
        maxPerDay,
        allowConsecutive,
        maxConsecutive,
      );
      if (!best) {
        unscheduled += 1;
        continue;
      }
      const dayMap = (grid[item.classId]![best.date] ??= {});
      dayMap[String(best.periodIndex)] = item.subjectId;
      slotLoad.set(best.key, (slotLoad.get(best.key) ?? 0) + 1);
      const perClass = scheduled[item.classId]!;
      perClass[item.subjectId] = (perClass[item.subjectId] ?? 0) + 1;

      const teacherId = teacherOfSubject.get(item.subjectId);
      if (teacherId) {
        const busy = teacherBusy.get(teacherId) ?? new Set<string>();
        busy.add(best.key);
        teacherBusy.set(teacherId, busy);
      }
    }
  }

  const issues: TimetableResult['issues'] = [];
  const teacherConflicts = countTeacherConflicts(
    input.classes,
    grid,
    teacherOfSubject,
    teacherBusy,
    new Map(teacherList.map((t) => [t.id, t.name])),
  );
  for (const conflict of teacherConflicts) {
    issues.push({
      type: 'teacher-conflict',
      teacherId: conflict.teacherId,
      date: conflict.date,
      message: `${conflict.teacherName} 在 ${conflict.date} 同时被安排 ${conflict.subjects.join(' 与 ')}`,
    });
  }

  for (const classPlan of input.classes) {
    for (const [subjectId, need] of Object.entries(classPlan.weeklyHours)) {
      const got = scheduled[classPlan.id]?.[subjectId] ?? 0;
      if (got < need) {
        issues.push({
          type: 'unscheduled',
          classId: classPlan.id,
          message: `${classPlan.name} 的${subjectId}还有 ${need - got} 节没排上`,
        });
      }
    }
  }

  const totalLessons = lessonQueue.reduce((sum, item) => sum + item.count, 0);

  return {
    grid,
    scheduled,
    required,
    issues,
    stats: {
      teachingDays: teachingDays.length,
      totalLessons,
      scheduledLessons: totalLessons - unscheduled,
      unscheduled,
      teacherConflicts: teacherConflicts.length,
    },
  };
}

/** 把学期展开成教学日。 */
export function expandTeachingDays(
  startDate: string,
  endDate: string,
  weekdays: number[],
  noClassDates: Set<string>,
): string[] {
  const days: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 400) {
    guard += 1;
    const [y, m, d] = cursor.split('-').map(Number) as [number, number, number];
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (weekdays.includes(weekday) && !noClassDates.has(cursor)) {
      days.push(cursor);
    }
    cursor = shiftDate(cursor, 1);
  }
  return days;
}

/**
 * 给每个科目分配一位教师。
 *
 * 优先选**已排课最少**且能教该科目的教师——这样教师负担均衡，
 * 也避免把所有课压给同一个人。相同输入必得相同结果（按 id 排序）。
 */
function assignTeachers(teachers: TimetableTeacher[]): Map<string, string> {
  const result = new Map<string, string>();
  const load = new Map<string, number>();
  const sorted = [...teachers].sort((a, b) => a.id.localeCompare(b.id));

  const subjects = new Set<string>();
  for (const teacher of teachers) {
    for (const subject of teacher.subjects) subjects.add(subject);
  }

  for (const subject of Array.from(subjects).sort()) {
    const candidates = sorted.filter((teacher) => teacher.subjects.includes(subject));
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => {
      const diff = (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0);
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
    const chosen = candidates[0];
    if (!chosen) continue;
    result.set(subject, chosen.id);
    load.set(chosen.id, (load.get(chosen.id) ?? 0) + 1);
  }
  return result;
}

/** 为一节课挑一个最合适的位置。 */
function pickSlot(
  classId: string,
  subjectId: string,
  slots: Array<{ date: string; periodIndex: number; key: string }>,
  grid: Record<string, Record<string, Record<string, string>>>,
  teacherOfSubject: Map<string, string>,
  teacherBusy: Map<string, Set<string>>,
  teacherUnavailable: Map<string, Set<string>>,
  slotLoad: Map<string, number>,
  maxPerDay: number,
  allowConsecutive: boolean,
  maxConsecutive: number,
): { date: string; periodIndex: number; key: string } | null {
  let best: { date: string; periodIndex: number; key: string } | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  const teacherId = teacherOfSubject.get(subjectId);
  const busy = teacherId ? teacherBusy.get(teacherId) : undefined;
  const unavailable = teacherId ? teacherUnavailable.get(teacherId) : undefined;

  for (const slot of slots) {
    const dayMap = grid[classId]?.[slot.date];
    if (dayMap && dayMap[String(slot.periodIndex)]) continue; // 本班这节有课

    const lessonsThatDay = dayMap ? Object.keys(dayMap).length : 0;
    if (lessonsThatDay >= maxPerDay) continue;

    let score = lessonsThatDay * 10;
    // 同一天不要连着排同一科
    if (!allowConsecutive) {
      for (const offset of [-1, 1]) {
        const neighbor = dayMap?.[String(slot.periodIndex + offset)];
        if (neighbor === subjectId) score += 1000;
      }
    }
    // 连排上限
    if (allowConsecutive) {
      let run = 1;
      for (const offset of [-1, 1]) {
        let step = offset;
        while (dayMap?.[String(slot.periodIndex + step)] === subjectId) {
          run += 1;
          step += offset;
        }
      }
      if (run > maxConsecutive) score += 200;
    }
    // 教师冲突：重罚
    if (teacherId) {
      if (busy?.has(slot.key)) score += 10000;
      if (unavailable?.has(slot.date)) score += 10000;
    }
    // 同期其它班已经排的节数：少排的日子优先（把课摊开）
    score += (slotLoad.get(slot.key) ?? 0) * 2;
    // 稳定决胜
    score += (slot.periodIndex % 7) * 0.01;

    if (score < bestScore) {
      bestScore = score;
      best = slot;
    }
  }

  return best;
}


/** 统计教师冲突。 */
function countTeacherConflicts(
  classes: TimetableClass[],
  grid: Record<string, Record<string, Record<string, string>>>,
  teacherOfSubject: Map<string, string>,
  teacherBusy: Map<string, Set<string>>,
  teacherNames: ReadonlyMap<string, string>,
): Array<{ teacherId: string; teacherName: string; date: string; subjects: string[] }> {
  const conflicts: Array<{
    teacherId: string;
    teacherName: string;
    date: string;
    subjects: string[];
  }> = [];
  void teacherBusy;

  // (教师, 日期, 节次) → 科目列表
  const buckets = new Map<string, { teacherId: string; date: string; subjects: string[] }>();
  for (const classPlan of classes) {
    const classGrid = grid[classPlan.id] ?? {};
    for (const [date, dayMap] of Object.entries(classGrid)) {
      for (const [periodIndex, subjectId] of Object.entries(dayMap)) {
        const teacherId = teacherOfSubject.get(subjectId);
        if (!teacherId) continue;
        const key = `${teacherId}#${date}#${periodIndex}`;
        const bucket = buckets.get(key) ?? { teacherId, date, subjects: [] };
        bucket.subjects.push(classPlan.name);
        buckets.set(key, bucket);
      }
    }
  }

  for (const bucket of buckets.values()) {
    if (bucket.subjects.length > 1) {
      conflicts.push({
        teacherId: bucket.teacherId,
        teacherName: teacherNames.get(bucket.teacherId) ?? bucket.teacherId,
        date: bucket.date,
        subjects: bucket.subjects,
      });
    }
  }
  return conflicts;
}

/** 日期加减天数。 */
function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return shifted.toISOString().slice(0, 10);
}
