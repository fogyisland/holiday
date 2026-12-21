import { calculateBazi, formatBazi } from './bazi.js';
import { majorGroupsData } from './data.js';

/**
 * 高中选科推荐内核。 *
 * ## 依据
 *
 * - 专业选科要求：《普通高校本科招生专业选考科目要求指引（试行）》（教育部 2021）。
 *   通用规则是——理工农医类要 **物理 + 化学**，法学要 **历史**，
 *   经济学类 **物理或历史**，多数文科类不限。
 * - 赋分：新高考选考科目按**全省选考学生的位次**折算赋分，不是原始分。
 *   所以**位次比分数重要**——同一个原始分，在选的人多的科目里赋分更低。
 *
 * ## 评估口径
 *
 * 每个候选组合打两个分：
 *
 * 1. **专业覆盖率**：能报考的专业大类权重占比。权重是按大类招生规模粗略估计的，
 *    用来比大小，不代表真实名额。
 * 2. **学科优势**：所选科目位次折算成标准分（z 分数）后的均值。
 *    位次越靠前，z 越高。
 *
 * 综合分 = 0.65 × 覆盖率 + 0.35 × 优势。覆盖率权重更高：
 * 报不了专业是硬伤，分数优势可以再调整。
 */

/** 六个选考科目。 */
export const SUBJECT_IDS = [
  'physics',
  'chemistry',
  'biology',
  'politics',
  'history',
  'geography',
] as const;

export type SubjectId = (typeof SUBJECT_IDS)[number];

export const SUBJECT_NAMES: Record<SubjectId, string> = {
  physics: '物理',
  chemistry: '化学',
  biology: '生物',
  politics: '政治',
  history: '历史',
  geography: '地理',
};

/** 选科模式。 */
export type SelectionMode = '3+3' | '3+1+2';

/** 某门科目的选科要求。 */
export interface Requirement {
  /** 必须同时选中的科目。 */
  required: SubjectId[];
  /** 至少要选中其中一门。 */
  anyOf: SubjectId[];
  /** 选了就不允许的科目。 */
  forbidden: SubjectId[];
}

/** 3+1+2 模式下的要求（首选 + 再选）。 */
export interface Requirement312 {
  /** 首选必须是物理 / 历史 / 任意。 */
  first: 'physics' | 'history' | 'either';
  /** 再选里必须同时选中的科目。 */
  required: SubjectId[];
  /** 再选里至少要选中其中一门。 */
  anyOf: SubjectId[];
}

/** 一个专业大类。 */
export interface MajorGroup {
  id: string;
  name: string;
  /** 学科门类。 */
  discipline: string;
  /** 3+3 模式下的选科要求。 */
  p3: Requirement;
  /** 3+1+2 模式下的要求；不填则按 3+3 推导。 */
  p312?: Requirement312;
  /** 大致招生规模权重（百分比，全表合计 100）。 */
  weight: number;
  /** 常见就业方向，给用户看"这个组合通向哪儿"。 */
  careers?: string;
}

const req = (
  required: SubjectId[] = [],
  anyOf: SubjectId[] = [],
  forbidden: SubjectId[] = [],
): Requirement => ({ required, anyOf, forbidden });

/**
 * 专业大类与选科要求表。
 *
 * 数据放在 `src/data/major-groups.json` 而不是硬编码在代码里：
 * 教育部会增补专业选科要求，改数据不需要改代码，改完直接生效。
 * JSON 里带 `version` 与 `source`，页面会显示当前用的是哪一版依据。
 *
 * 权重是**粗略估计**（按大类招生规模），只用于给组合排序，
 * 不代表真实名额。真实要求以各高校当年发布的选考科目要求为准。
 */
export const REQUIREMENTS_VERSION: string = majorGroupsData.version;
export const REQUIREMENTS_SOURCE: string = majorGroupsData.source;
export const REQUIREMENTS_NOTE: string = majorGroupsData.note;

export const MAJOR_GROUPS: readonly MajorGroup[] =
  majorGroupsData.groups as unknown as MajorGroup[];


/** 一次考试的分数与位次。 */
export interface ExamEntry {
  /** 原始分（可空：有些考试只记位次）。 */
  score?: number | null;
  /** 全省位次（可空）。 */
  rank?: number | null;
}

/** 一门科目的输入。 */
export interface SubjectInput {
  subjectId: SubjectId;
  exams: ExamEntry[];
  /**
   * 该科**全校**选考人数——位次换算百分位时作分母。
   *
   * 注意是**全校**不是全省：校内考试给出的位次是"该校该科选考学生"里的排名，
   * 用全省人数当分母会把百分位压得很低，学科优势分整体失真。
   * （正式赋分按省内位次折算，那是招生录取口径，与这里的"选科比较"不是一回事。）
   *
   * 高一各科人数一致，通常**不需要**逐科指定——用 `defaultCandidateCount`
   * 给一个全校人数即可。这个字段留给人数确实不同的年级（如高二已分科）。
   */
  candidateCount?: number | null;
}

/** 位次取值策略。 */
export type RankStrategy =
  /** 取最好的一次（位次最靠前）。 */
  | 'best'
  /** 取最近一次。 */
  | 'latest'
  /** 各次考试的百分位取平均（样本少时更稳）。 */
  | 'average';

/** 选科推荐输入。 */
export interface SubjectSelectionInput {
  mode: SelectionMode;
  /** 3+1+2 模式下的首选科目。 */
  firstChoice?: 'physics' | 'history';
  subjects: SubjectInput[];
  /** 位次取最好的一次还是最近一次。 */
  rankStrategy?: RankStrategy;
  /** 未填 candidateCount 时的兜底人数（该校该科选考人数）。 */
  defaultCandidateCount?: number;
  /** 出生信息：用于「八卦选科」（文化娱乐参考，不参与主评分）。 */
  bazi?: BaziSelection | null;
  /**
   * 用户的目标专业大类 id（如「计算机」「临床医学」）。
   *
   * 有目标时，排序以**目标专业覆盖率**为主——「能报多少专业」不是学生关心的问题，
   * 「我能不能报想学的专业」才是。
   */
  targetGroups?: string[];
}

/** 某科的分析结果。 */
export interface SubjectAnalysis {
  subjectId: SubjectId;
  /** 采用了那一次的位次。 */
  usedRank: number | null;
  /** 最好的一次位次。 */
  bestRank: number | null;
  /** 最好的一次分数。 */
  bestScore: number | null;
  /** 位次百分位（0–1，越大越好）。 */
  percentile: number | null;
  /** 标准化分数（z 分数）。 */
  z: number | null;
  /** 模拟赋分（30–100），各科可比。 */
  assignedScore: number | null;
  /** 提示。 */
  notes: string[];
}

/** 去掉某科后的覆盖率（边际影响）。 */
export interface DropImpact {
  subjectId: SubjectId;
  /** 去掉该科后的专业覆盖率。 */
  coverageWithout: number;
  /** 少了多少（百分点）。 */
  loss: number;
}

/** 一个候选组合。 */
export interface SubjectCombination {
  subjects: SubjectId[];
  /** 组合名称，如「物理 + 化学 + 生物」。 */
  label: string;
  /** 能报考的专业大类 id。 */
  openGroups: string[];
  /** 报不了的专业大类 id。 */
  blockedGroups: string[];
  /** 全局专业覆盖率 0–1。 */
  coverage: number;
  /** 目标专业的覆盖率 0–1（没设目标时等于 coverage）。 */
  targetCoverage: number;
  /** 目标专业里报不了的 id。 */
  blockedTargets: string[];
  /** 学科优势 0–1（用模拟赋分算，已归一）。 */
  advantage: number;
  /** 学科均衡度 0–1（1 = 各科位次接近，没有明显短板）。 */
  balance: number;
  /** 边际影响：去掉某一科后覆盖率掉多少。 */
  dropImpact: DropImpact[];
  /** 综合得分 0–1。 */
  score: number;
  /** 命理倾向匹配度 0–1（仅在提供出生信息时计算；**不计入** score）。 */
  mysticalScore: number | null;
  /** 命理倾向命中的科目（文化参考）。 */
  mysticalMatches: SubjectId[];
  /** 提示。 */
  notes: string[];
}

/** 推荐结果。 */
export interface SubjectRecommendationResult {
  mode: SelectionMode;
  /** 排序后的组合。 */
  combinations: SubjectCombination[];
  /** 各科分析。 */
  subjectAnalysis: SubjectAnalysis[];
  /** 八字结果（提供出生信息时才有）。 */
  bazi: BaziSummary | null;
  /** 本次评估所用的选科要求数据版本与出处。 */
  requirements: { version: string; source: string; note: string };
  /** 全局提示。 */
  notes: string[];
}

/** 八字摘要（给页面展示用）。 */
export interface BaziSummary {
  date: string;
  birthHour: number | null;
  /** 四柱，如「丙午 丁酉 戊申 丙辰」。 */
  pillars: string;
  /** 逐柱。 */
  detail: Array<{ name: string; stem: string; branch: string }>;
  /** 五行计数。 */
  elementCounts: Record<string, number>;
  /** 最弱的两项。 */
  weakest: string[];
  strongest: string;
  /** 分界说明。 */
  boundaryNote: string;
  /** 命理倾向对应的学科。 */
  suggestedSubjects: SubjectId[];
}

/** 覆盖率权重 vs 学科优势权重。 */
const COVERAGE_WEIGHT = 0.65;
const ADVANTAGE_WEIGHT = 0.35;

/** 有目标专业时的权重：目标专业覆盖率优先，全局覆盖率次之。 */
const TARGET_WEIGHT = 0.6;
const TARGET_COVERAGE_WEIGHT = 0.25;
const TARGET_ADVANTAGE_WEIGHT = 0.15;

/**
 * 模拟赋分：把「位次百分位」换算成分数（阶梯赋分，30–100）。
 *
 * 为什么不用标准分（z 分数）直接比较：**各科的选考群体不同**
 * （选物理的和选历史的不是同一批人，走的也不是同一套卷子），
 * 物理的 z=1.5 和历史的 z=1.5 对应的实际分数差距并不一样。
 * 赋分分是各省在用的口径，用它各科才真正可比。
 *
 * 阶梯（按多数省份的做法）：
 * 前 15% → 86–100；15%–50% → 71–85；50%–85% → 56–70；
 * 85%–98% → 41–55；最后 2% → 30–40。
 * 同一档内按百分位线性插值。
 *
 * 各省的具体划档略有差异，这里取常见口径，仅用于**比较**而非录取。
 */
export function simulateAssignedScore(percentile: number): number {
  const p = Math.min(Math.max(percentile, 0), 1);
  if (p >= 0.85) return 86 + ((p - 0.85) / 0.15) * 14;
  if (p >= 0.5) return 71 + ((p - 0.5) / 0.35) * 14;
  if (p >= 0.15) return 56 + ((p - 0.15) / 0.35) * 14;
  if (p >= 0.02) return 41 + ((p - 0.02) / 0.13) * 14;
  return 30 + (p / 0.02) * 10;
}

/**
 * 五行 → 学科倾向（**文化解释**，不是官方依据）。
 *
 * 这套对应是民间命理里常见的说法：金属主收敛与精密，水主流动与记忆，
 * 木主生长，火主能量，土主承载。落到学科上是一种**文化趣味**，
 * 站点里会明确标注"仅供娱乐参考"，且**不参与**专业覆盖率与学科优势的评分，
 * 只作为独立的一栏展示。
 */
export const ELEMENT_SUBJECTS: Record<
  'wood' | 'fire' | 'earth' | 'metal' | 'water',
  SubjectId[]
> = {
  metal: ['physics', 'chemistry'],
  wood: ['biology'],
  water: ['history'],
  fire: ['politics'],
  earth: ['geography'],
};

/** 八卦选科的输入（出生信息）。 */
export interface BaziSelection {
  /** 公历出生日期 `YYYY-MM-DD`。 */
  date: string;
  /** 出生小时 0–23；不给则按子时计。 */
  hour?: number | null;
}

/** 标准正态分布的分位数（Z 分数）。 */
export function normalQuantile(p: number): number {
  if (p <= 0) return -3.5;
  if (p >= 1) return 3.5;
  const clamped = Math.min(Math.max(p, 1e-6), 1 - 1e-6);
  // Acklam 有理逼近，精度约 1e-9，够用。
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  let q: number;
  let r: number;
  if (clamped < pLow) {
    q = Math.sqrt(-2 * Math.log(clamped));
    return poly(c, q) / poly([...d, 1], q);
  }
  if (clamped <= 1 - pLow) {
    q = clamped - 0.5;
    r = q * q;
    return (poly(a, r) * q) / poly([...b, 1], r);
  }
  q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -poly(c, q) / poly([...d, 1], q);
}

/** Horner 法求值：((c0·x + c1)·x + c2)… */
function poly(coefficients: readonly number[], x: number): number {
  let result = coefficients[0] ?? 0;
  for (let i = 1; i < coefficients.length; i++) {
    result = result * x + (coefficients[i] ?? 0);
  }
  return result;
}

/** 组合是否满足某专业大类的选科要求。 */
export function groupAllowed(
  group: MajorGroup,
  subjects: readonly SubjectId[],
  mode: SelectionMode,
  firstChoice?: 'physics' | 'history',
): boolean {
  const chosen = new Set(subjects);

  if (mode === '3+3') {
    for (const required of group.p3.required) {
      if (!chosen.has(required)) return false;
    }
    if (group.p3.anyOf.length > 0 && !group.p3.anyOf.some((s) => chosen.has(s))) {
      return false;
    }
    for (const forbidden of group.p3.forbidden) {
      if (chosen.has(forbidden)) return false;
    }
    return true;
  }

  const rule = group.p312 ?? derive312(group);
  if (rule.first === 'physics' && firstChoice !== 'physics') return false;
  if (rule.first === 'history' && firstChoice !== 'history') return false;

  // 再选科目池（首选已定，再选里不能再出现首选）
  const secondPool = new Set(
    subjects.filter((s) => s !== firstChoice),
  );
  for (const required of rule.required) {
    if (!secondPool.has(required)) return false;
  }
  if (rule.anyOf.length > 0 && !rule.anyOf.some((s) => secondPool.has(s))) {
    return false;
  }
  return true;
}

/** 3+3 的要求推导成 3+1+2 的要求（多数专业两边一致）。 */
function derive312(group: MajorGroup): Requirement312 {
  const { required, anyOf } = group.p3;
  const first: Requirement312['first'] = required.includes('physics')
    ? 'physics'
    : required.includes('history')
      ? 'history'
      : anyOf.includes('physics') || anyOf.includes('history')
        ? 'either'
        : 'either';
  // 推导时把"必须在再选里"的科目留着，首选科目本身不算。
  const secondRequired = required.filter((s) => s !== 'physics' && s !== 'history');
  const secondAnyOf = anyOf.filter((s) => s !== 'physics' && s !== 'history');
  return { first, required: secondRequired, anyOf: secondAnyOf };
}

/** 枚举某个模式下的所有候选组合。 */
export function candidateCombinations(
  mode: SelectionMode,
  firstChoice?: 'physics' | 'history',
): SubjectId[][] {
  const combos: SubjectId[][] = [];
  if (mode === '3+3') {
    for (const a of SUBJECT_IDS) {
      for (const b of SUBJECT_IDS) {
        if (b <= a) continue;
        for (const c of SUBJECT_IDS) {
          if (c <= b) continue;
          combos.push([a, b, c]);
        }
      }
    }
    return combos;
  }

  // 3+1+2：首选物理或历史，再选 2 门（不含首选本身）
  const pool: SubjectId[] = ['chemistry', 'biology', 'politics', 'history', 'geography'];
  // 指定了首选就只枚举该首选的组合——用户已经定了首选，
  // 把另一种首选的组合混进来只会让推荐列表变长且没意义。
  const firstChoices: Array<'physics' | 'history'> = firstChoice ? [firstChoice] : ['physics', 'history'];
  for (const first of firstChoices) {
    const rest = pool.filter((s) => s !== first);
    for (let i = 0; i < rest.length; i++) {
      for (let j = i + 1; j < rest.length; j++) {
        combos.push([first, rest[i]!, rest[j]!]);
      }
    }
  }
  return combos;
}

/** 生成选科推荐。 */
export function recommendSubjects(
  input: SubjectSelectionInput,
): SubjectRecommendationResult {
  const notes: string[] = [];
  const strategy = input.rankStrategy ?? 'best';
  // 默认按"一个普通高中年级约 1000 人"估算——是**全校**口径，不是全省。
  const defaultCount = input.defaultCandidateCount ?? 1000;

  // —— 各科分析 ——
  const analysisBySubject = new Map<SubjectId, SubjectAnalysis>();
  for (const subject of input.subjects) {
    const entries = subject.exams.filter((e) => (e.rank ?? null) !== null) as Array<{
      score?: number | null;
      rank: number;
    }>;
    const scores = subject.exams
      .map((e) => e.score)
      .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));

    const bestRank =
      entries.length > 0 ? Math.min(...entries.map((e) => e.rank)) : null;
    const lastRank = entries.length > 0 ? entries[entries.length - 1]!.rank : null;
    const averageRank =
      entries.length > 0
        ? Math.round(
            entries.reduce((sum, e) => sum + e.rank, 0) / entries.length,
          )
        : null;

    const candidateCount = subject.candidateCount ?? defaultCount;
    let percentile: number | null = null;
    let z: number | null = null;
    let assignedScore: number | null = null;
    const subjectNotes: string[] = [];

    /** 位次 → 百分位（越大越好）。 */
    const percentileOf = (rank: number): number =>
      candidateCount > 0
        ? Math.min(Math.max(1 - rank / candidateCount, 0), 1)
        : 0;

    if (entries.length > 0 && candidateCount > 0) {
      if (strategy === 'average' && entries.length > 1) {
        // 多次考试：各次的百分位取平均，再折算 z 与模拟赋分。
        // 比"挑最好一次"稳（不会被一次失常拉低），也比"挑最近一次"抗噪。
        const mean =
          entries.reduce((sum, e) => sum + percentileOf(e.rank), 0) /
          entries.length;
        percentile = mean;
        z = normalQuantile(mean);
        assignedScore = simulateAssignedScore(mean);
        subjectNotes.push(
          `${entries.length} 次考试的百分位取平均（${(mean * 100).toFixed(1)}%）`,
        );
      } else {
        const chosen = strategy === 'best' ? bestRank! : lastRank!;
        percentile = percentileOf(chosen);
        z = normalQuantile(percentile);
        assignedScore = simulateAssignedScore(percentile);
      }
    } else {
      subjectNotes.push('没有位次数据，该科不参与学科优势计算');
    }

    const usedRank =
      strategy === 'average' ? averageRank : strategy === 'best' ? bestRank : lastRank;

    if (entries.length > 1) {
      subjectNotes.push(
        `共 ${entries.length} 次有位次的考试，采用${strategy === 'best' ? '最好' : '最近'}一次`,
      );
    }

    analysisBySubject.set(subject.subjectId, {
      subjectId: subject.subjectId,
      usedRank,
      bestRank,
      bestScore: scores.length > 0 ? Math.max(...scores) : null,
      percentile,
      z,
      assignedScore,
      notes: subjectNotes,
    });
  }

  // —— 八字（可选；文化娱乐参考）——
  let baziSummary: BaziSummary | null = null;
  if (input.bazi?.date) {
    try {
      const bazi = calculateBazi(input.bazi.date, input.bazi.hour ?? null);
      const weakest = bazi.weakest;
      const suggested: SubjectId[] = [];
      for (const element of weakest) {
        for (const subject of ELEMENT_SUBJECTS[element]) {
          if (!suggested.includes(subject)) suggested.push(subject);
        }
      }
      baziSummary = {
        date: bazi.date,
        birthHour: bazi.birthHour,
        pillars: formatBazi(bazi),
        detail: [
          { name: '年柱', stem: bazi.year.stem, branch: bazi.year.branch },
          { name: '月柱', stem: bazi.month.stem, branch: bazi.month.branch },
          { name: '日柱', stem: bazi.day.stem, branch: bazi.day.branch },
          { name: '时柱', stem: bazi.hour.stem, branch: bazi.hour.branch },
        ],
        elementCounts: bazi.elementCounts,
        weakest,
        strongest: bazi.strongest,
        boundaryNote: bazi.boundaryNote,
        suggestedSubjects: suggested,
      };
      notes.push(
        '八字部分属于传统文化，仅供娱乐参考：它单独成栏展示，不参与专业覆盖率与学科优势的评分',
      );
    } catch {
      notes.push('出生信息无法解析成八字，已跳过命理倾向');
    }
  }

  // —— 逐组合评估 ——
  const totalWeight = MAJOR_GROUPS.reduce((sum, group) => sum + group.weight, 0);
  const targets = new Set(input.targetGroups ?? []);

  /** 某个科目组合能报考哪些专业大类。 */
  const allowedGroups = (subjects: readonly SubjectId[]): Set<string> => {
    const allowed = new Set<string>();
    for (const group of MAJOR_GROUPS) {
      if (groupAllowed(group, subjects, input.mode, input.firstChoice)) {
        allowed.add(group.id);
      }
    }
    return allowed;
  };

  /** 组合的全局覆盖率。 */
  const coverageOf = (subjects: readonly SubjectId[]): number => {
    const allowed = allowedGroups(subjects);
    let weight = 0;
    for (const group of MAJOR_GROUPS) {
      if (allowed.has(group.id)) weight += group.weight;
    }
    return totalWeight > 0 ? weight / totalWeight : 0;
  };

  const combinations: SubjectCombination[] = [];
  for (const subjects of candidateCombinations(input.mode, input.firstChoice)) {
    const allowed = allowedGroups(subjects);
    const openGroups: string[] = [];
    const blockedGroups: string[] = [];
    let openWeight = 0;

    for (const group of MAJOR_GROUPS) {
      if (allowed.has(group.id)) {
        openGroups.push(group.id);
        openWeight += group.weight;
      } else {
        blockedGroups.push(group.id);
      }
    }

    const coverage = totalWeight > 0 ? openWeight / totalWeight : 0;

    // —— 目标专业覆盖率 ——
    const targetList = MAJOR_GROUPS.filter((g) => targets.has(g.id));
    const blockedTargets = targetList
      .filter((g) => !allowed.has(g.id))
      .map((g) => g.id);
    const targetCoverage =
      targetList.length > 0
        ? (targetList.length - blockedTargets.length) / targetList.length
        : coverage;

    // —— 学科优势：模拟赋分（各科可比）——
    const percentiles = subjects
      .map((s) => analysisBySubject.get(s)?.percentile)
      .filter((value): value is number => typeof value === 'number');
    const assigned = subjects
      .map((s) => analysisBySubject.get(s)?.assignedScore)
      .filter((value): value is number => typeof value === 'number');
    const rawAdvantage =
      assigned.length > 0 ? assigned.reduce((a, b) => a + b, 0) / assigned.length : 0;
    // 赋分区间 30–100 → 归一到 0–1
    const advantage = (rawAdvantage - 30) / 70;

    // —— 学科均衡度：各科百分位越接近越均衡 ——
    const balance =
      percentiles.length > 1
        ? 1 - (Math.max(...percentiles) - Math.min(...percentiles))
        : 1;

    // —— 边际影响：去掉某一科后覆盖率掉多少 ——
    const dropImpact: DropImpact[] = subjects.map((subject) => {
      const without = coverageOf(subjects.filter((s) => s !== subject));
      return {
        subjectId: subject,
        coverageWithout: round(without, 4),
        loss: round(coverage - without, 4),
      };
    });

    const combinationNotes: string[] = [];
    if (assigned.length < subjects.length) {
      combinationNotes.push('有科目缺位次数据，优势分按已有科目估算');
    }
    if (targets.size > 0) {
      combinationNotes.push(
        blockedTargets.length > 0
          ? `报不了你的目标专业：${blockedTargets
              .map((id) => MAJOR_GROUPS.find((g) => g.id === id)?.name ?? id)
              .join('、')}`
          : '你的目标专业全部可报',
      );
    }
    if (percentiles.length > 1) {
      const spread = Math.max(...percentiles) - Math.min(...percentiles);
      if (spread > 0.5) {
        combinationNotes.push('各科位次差距较大，属偏科型；选科时优先押强势科');
      } else if (spread < 0.2) {
        combinationNotes.push('各科位次接近，属均衡型，选择空间更大');
      }
    }

    // —— 命理倾向（文化娱乐参考，单独一栏，不混进 score）——
    let mysticalScore: number | null = null;
    let mysticalMatches: SubjectId[] = [];
    if (baziSummary) {
      const suggested = baziSummary.suggestedSubjects;
      mysticalMatches = subjects.filter((subject) => suggested.includes(subject));
      mysticalScore = suggested.length > 0 ? mysticalMatches.length / suggested.length : 0;
      if (mysticalMatches.length > 0) {
        combinationNotes.push(
          `命理倾向命中：${mysticalMatches.map((s) => SUBJECT_NAMES[s]).join('、')}`,
        );
      }
    }

    if (!subjects.includes('chemistry') && subjects.includes('physics')) {
      combinationNotes.push('选了物理没选化学：大部分理工专业将无法报考');
    }
    if (subjects.includes('chemistry') && !subjects.includes('physics')) {
      combinationNotes.push('选了化学没选物理：理科与工科的主要通道关闭');
    }
    if (
      subjects.includes('physics') &&
      subjects.includes('biology') &&
      !subjects.includes('chemistry')
    ) {
      combinationNotes.push('物化生中的「化」缺席，临床医学类专业多不可报');
    }

    // 综合得分：有目标专业时以"目标专业覆盖率"为主，否则以全局覆盖率为准
    const score =
      targetList.length > 0
        ? TARGET_WEIGHT * targetCoverage +
          TARGET_COVERAGE_WEIGHT * coverage +
          TARGET_ADVANTAGE_WEIGHT * advantage
        : COVERAGE_WEIGHT * coverage + ADVANTAGE_WEIGHT * advantage;

    combinations.push({
      subjects,
      label: subjects.map((s) => SUBJECT_NAMES[s]).join(' + '),
      openGroups,
      blockedGroups,
      coverage: round(coverage, 4),
      targetCoverage: round(targetCoverage, 4),
      blockedTargets,
      advantage: round(advantage, 4),
      balance: round(balance, 4),
      dropImpact,
      score: round(score, 4),
      mysticalScore: mysticalScore === null ? null : round(mysticalScore, 4),
      mysticalMatches,
      notes: combinationNotes,
    });
  }

  combinations.sort((a, b) => b.score - a.score);

  if (input.mode === '3+1+2') {
    notes.push('3+1+2 模式：首选科目已固定，再选科目的组合按首选分别枚举');
  } else {
    notes.push('3+3 模式：六门选考科目里任选三门');
  }
  notes.push(
    '覆盖率按专业大类的粗略权重估算，只用于排序；真实要求以各高校当年发布的选考科目要求为准',
  );
  notes.push(
    '位次换算用的是**全校**该科选考人数（校内考试的位次是校内的排名）；正式赋分按省内位次折算',
  );
  if (targets.size > 0) {
    notes.push(
      '已按你选的目标专业重新排序：**目标专业覆盖率**是排序主键，全局覆盖率只作参考',
    );
  }

  return {
    mode: input.mode,
    combinations,
    subjectAnalysis: [...analysisBySubject.values()],
    bazi: baziSummary,
    requirements: {
      version: REQUIREMENTS_VERSION,
      source: REQUIREMENTS_SOURCE,
      note: REQUIREMENTS_NOTE,
    },
    notes,
  };
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
