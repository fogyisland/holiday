import { describe, it, expect } from 'vitest';
import {
  candidateCombinations,
  groupAllowed,
  normalQuantile,
  recommendSubjects,
  simulateAssignedScore,
  MAJOR_GROUPS,
  REQUIREMENTS_VERSION,
  REQUIREMENTS_SOURCE,
  REQUIREMENTS_NOTE,
  type SubjectId,
} from '../src/subjects.js';

describe('normalQuantile', () => {
  it('中位数是 0', () => {
    expect(normalQuantile(0.5)).toBeCloseTo(0, 6);
  });

  it('与标准正态分布表一致', () => {
    expect(normalQuantile(0.01)).toBeCloseTo(-2.326348, 5);
    expect(normalQuantile(0.25)).toBeCloseTo(-0.674490, 5);
    expect(normalQuantile(0.75)).toBeCloseTo(0.674490, 5);
    expect(normalQuantile(0.99)).toBeCloseTo(2.326348, 5);
  });

  it('两端不越界', () => {
    expect(normalQuantile(0)).toBeLessThan(0);
    expect(normalQuantile(1)).toBeGreaterThan(0);
  });
});

describe('candidateCombinations', () => {
  it('3+3 有 20 种组合', () => {
    expect(candidateCombinations('3+3')).toHaveLength(20);
  });

  it('3+1+2 有 16 种组合（首选物理 10 种 + 首选历史 6 种）', () => {
    expect(candidateCombinations('3+1+2')).toHaveLength(16);
  });

  it('3+1+2 的每个组合都把首选科目放在首位', () => {
    for (const combo of candidateCombinations('3+1+2', 'physics')) {
      expect(combo[0]).toBe('physics');
      expect(combo.filter((s) => s === 'physics')).toHaveLength(1);
    }
    for (const combo of candidateCombinations('3+1+2', 'history')) {
      expect(combo[0]).toBe('history');
      expect(combo).not.toContain('physics');
    }
  });
});

describe('groupAllowed（专业选科要求）', () => {
  const find = (id: string) => MAJOR_GROUPS.find((g) => g.id === id)!;

  it('计算机类必须物理 + 化学', () => {
    const group = find('computer');
    expect(groupAllowed(group, ['physics', 'chemistry', 'biology'], '3+3')).toBe(true);
    expect(groupAllowed(group, ['physics', 'biology', 'history'], '3+3')).toBe(false);
    expect(groupAllowed(group, ['chemistry', 'biology', 'history'], '3+3')).toBe(false);
  });

  it('3+1+2 下计算机类要首选物理 + 再选化学', () => {
    const group = find('computer');
    expect(groupAllowed(group, ['physics', 'chemistry', 'biology'], '3+1+2', 'physics')).toBe(true);
    expect(groupAllowed(group, ['physics', 'biology', 'history'], '3+1+2', 'physics')).toBe(false);
    expect(groupAllowed(group, ['history', 'chemistry', 'biology'], '3+1+2', 'history')).toBe(false);
  });

  it('临床医学要物理 + 化学 + 生物', () => {
    const group = find('clinical-medicine');
    expect(groupAllowed(group, ['physics', 'chemistry', 'biology'], '3+3')).toBe(true);
    expect(groupAllowed(group, ['physics', 'chemistry', 'geography'], '3+3')).toBe(false);
  });

  it('护理学不限选科', () => {
    const group = find('nursing');
    expect(groupAllowed(group, ['history', 'politics', 'geography'], '3+3')).toBe(true);
  });

  it('地理科学类要物理或历史', () => {
    const group = find('geography-major');
    expect(groupAllowed(group, ['physics', 'history', 'geography'], '3+3')).toBe(true);
    expect(groupAllowed(group, ['chemistry', 'biology', 'geography'], '3+3')).toBe(false);
  });
});

describe('simulateAssignedScore（阶梯赋分）', () => {
  it('顶端与末端落在 100 / 30', () => {
    expect(simulateAssignedScore(1)).toBeCloseTo(100, 6);
    expect(simulateAssignedScore(0)).toBeCloseTo(30, 6);
  });

  it('档位边界处的分数连续', () => {
    // 前 15% → 86 分；前 50% → 71 分；前 85% → 56 分
    expect(simulateAssignedScore(0.85)).toBeCloseTo(86, 6);
    expect(simulateAssignedScore(0.5)).toBeCloseTo(71, 6);
    expect(simulateAssignedScore(0.15)).toBeCloseTo(56, 6);
    expect(simulateAssignedScore(0.02)).toBeCloseTo(41, 6);
  });

  it('百分位越高分数越高（单调）', () => {
    let previous = -1;
    for (const p of [0.01, 0.1, 0.3, 0.6, 0.9, 0.99]) {
      const score = simulateAssignedScore(p);
      expect(score).toBeGreaterThan(previous);
      previous = score;
    }
  });
});

describe('recommendSubjects', () => {  const subjects = [
    { subjectId: 'physics' as const, exams: [{ score: 100, rank: 50 }], candidateCount: 1000 },
    { subjectId: 'chemistry' as const, exams: [{ score: 95, rank: 80 }], candidateCount: 600 },
    { subjectId: 'biology' as const, exams: [{ score: 92, rank: 120 }], candidateCount: 400 },
    { subjectId: 'history' as const, exams: [{ score: 88, rank: 90 }], candidateCount: 500 },
    { subjectId: 'politics' as const, exams: [{ score: 85, rank: 150 }], candidateCount: 300 },
    { subjectId: 'geography' as const, exams: [{ score: 87, rank: 110 }], candidateCount: 300 },
  ];

  it('给出按得分排序的组合', () => {
    const result = recommendSubjects({ mode: '3+1+2', firstChoice: 'physics', subjects });
    expect(result.combinations.length).toBe(10);
    for (let i = 1; i < result.combinations.length; i++) {
      expect(result.combinations[i - 1]!.score).toBeGreaterThanOrEqual(
        result.combinations[i]!.score,
      );
    }
  });

  it('含物化的组合覆盖率明显更高', () => {
    const result = recommendSubjects({ mode: '3+1+2', firstChoice: 'physics', subjects });
    const best = result.combinations[0]!;
    expect(best.subjects).toContain('chemistry');
    expect(best.coverage).toBeGreaterThan(0.8);

    const noChemistry = result.combinations.find(
      (c) => c.subjects.includes('physics') && !c.subjects.includes('chemistry'),
    );
    expect(noChemistry).toBeDefined();
    expect(noChemistry!.coverage).toBeLessThan(best.coverage);
    expect(noChemistry!.notes.join('')).toContain('化学');
  });

  it('位次换算成百分位与 z 分数（按全校人数）', () => {
    const result = recommendSubjects({ mode: '3+3', subjects });
    const physics = result.subjectAnalysis.find((a) => a.subjectId === 'physics')!;
    expect(physics.usedRank).toBe(50);
    // 全校 1000 人里排第 50 → 前 5% → z ≈ 1.6449
    expect(physics.percentile).toBeCloseTo(0.95, 5);
    expect(physics.z).toBeCloseTo(1.644854, 4);
  });

  it('未填人数时按全校规模估算，而不是全省', () => {
    const result = recommendSubjects({
      mode: '3+3',
      subjects: [{ subjectId: 'physics', exams: [{ score: 100, rank: 50 }] }],
    });
    const physics = result.subjectAnalysis.find((a) => a.subjectId === 'physics')!;
    // 默认全校 1000 人：第 50 名 → 前 5%
    expect(physics.percentile).toBeCloseTo(0.95, 5);
  });

  it('取最近一次还是最好一次，按 rankStrategy 走', () => {    const multi = [
      {
        subjectId: 'physics' as const,
        exams: [
          { score: 100, rank: 3000 },
          { score: 90, rank: 20000 },
        ],
        candidateCount: 100000,
      },
    ];
    const best = recommendSubjects({ mode: '3+3', subjects: multi, rankStrategy: 'best' });
    expect(best.subjectAnalysis[0]!.usedRank).toBe(3000);

    const latest = recommendSubjects({ mode: '3+3', subjects: multi, rankStrategy: 'latest' });
    expect(latest.subjectAnalysis[0]!.usedRank).toBe(20000);
  });

  it('没有位次数据时也不报错，只是优势分缺失', () => {
    const result = recommendSubjects({
      mode: '3+3',
      subjects: [{ subjectId: 'physics', exams: [{ score: 100, rank: null }] }],
    });
    expect(result.combinations.length).toBe(20);
    expect(result.subjectAnalysis[0]!.usedRank).toBeNull();
  });

  it('带上出生信息会给出八字与命理倾向，且不混进主评分', () => {
    const withBazi = recommendSubjects({
      mode: '3+3',
      subjects,
      bazi: { date: '2008-08-08', hour: 10 },
    });
    expect(withBazi.bazi).not.toBeNull();
    expect(withBazi.bazi!.pillars.split(' ')).toHaveLength(4);
    expect(withBazi.bazi!.suggestedSubjects.length).toBeGreaterThan(0);

    const withoutBazi = recommendSubjects({ mode: '3+3', subjects });
    // 同样的输入，八字不改变主评分
    expect(withBazi.combinations[0]!.score).toBe(withoutBazi.combinations[0]!.score);
    // 但会多出「命理倾向」这一栏
    expect(withBazi.combinations[0]!.mysticalScore).not.toBeNull();
    expect(withoutBazi.combinations[0]!.mysticalScore).toBeNull();
  });

  it('专业大类的权重合计为 100', () => {
    const total = MAJOR_GROUPS.reduce((sum, group) => sum + group.weight, 0);
    expect(Math.round(total)).toBe(100);
  });

  it('选科要求数据带版本号与出处', () => {
    expect(REQUIREMENTS_VERSION).toMatch(/^\d{4}\.\d+$/);
    expect(REQUIREMENTS_SOURCE).toContain('教育部');
    expect(REQUIREMENTS_NOTE.length).toBeGreaterThan(10);
  });

  it('每个专业大类都写明了学科门类与就业方向', () => {
    for (const group of MAJOR_GROUPS) {
      expect(group.discipline.length).toBeGreaterThan(0);
      expect(group.careers?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('3+1+2 下首选历史时，物理+化学的组合不被枚举', () => {
    const combos = candidateCombinations('3+1+2', 'history');
    for (const combo of combos) {
      expect(combo).not.toContain('physics');
      expect(combo).toContain('history');
    }
    // 指定首选后只枚举该首选的组合：历史首选 6 种、物理首选 10 种
    expect(combos).toHaveLength(6);
    expect(candidateCombinations('3+1+2', 'physics')).toHaveLength(10);
  });

  it('推荐结果的组合都是合法选科', () => {
    const result = recommendSubjects({ mode: '3+3', subjects });
    for (const combo of result.combinations) {
      expect(new Set(combo.subjects).size).toBe(3);
      for (const subject of combo.subjects as SubjectId[]) {
        expect(['physics', 'chemistry', 'biology', 'politics', 'history', 'geography']).toContain(
          subject,
        );
      }
    }
  });

  it('average 策略：各次百分位取平均', () => {
    const multi = [
      {
        subjectId: 'physics' as const,
        exams: [
          { score: 100, rank: 100 },
          { score: 90, rank: 900 },
        ],
        candidateCount: 1000,
      },
    ];
    const result = recommendSubjects({
      mode: '3+3',
      subjects: multi,
      rankStrategy: 'average',
    });
    const analysis = result.subjectAnalysis[0]!;
    // 百分位 (0.9 + 0.1) / 2 = 0.5
    expect(analysis.percentile).toBeCloseTo(0.5, 5);
    expect(analysis.usedRank).toBe(500); // 位次取平均
    expect(analysis.assignedScore).not.toBeNull();
  });

  it('给出每科的模拟赋分', () => {
    const result = recommendSubjects({ mode: '3+3', subjects });
    const physics = result.subjectAnalysis.find((a) => a.subjectId === 'physics')!;
    // 全校 1000 人里排第 50 → 前 5% → 赋分档 A 起点附近
    expect(physics.assignedScore).toBeGreaterThan(86);
    expect(physics.assignedScore).toBeLessThanOrEqual(100);
  });

  it('目标专业决定排序主键', () => {
    // 目标：计算机类（要物理 + 化学）→ 含化学的组合才拿得到
    const withTarget = recommendSubjects({
      mode: '3+1+2',
      firstChoice: 'physics',
      subjects,
      targetGroups: ['computer'],
    });
    const withChemistry = withTarget.combinations.find((c) => c.subjects.includes('chemistry'));
    expect(withChemistry).toBeDefined();
    expect(withChemistry!.targetCoverage).toBe(1);
    expect(withChemistry!.blockedTargets).toEqual([]);

    for (const combo of withTarget.combinations) {
      if (!combo.subjects.includes('chemistry')) {
        expect(combo.targetCoverage).toBe(0);
        expect(combo.blockedTargets).toContain('computer');
      }
    }
  });

  it('给出边际影响：去掉某科覆盖率掉多少', () => {
    const result = recommendSubjects({ mode: '3+3', subjects });
    const best = result.combinations[0]!;
    expect(best.dropImpact.length).toBe(3);
    for (const impact of best.dropImpact) {
      expect(impact.coverageWithout).toBeLessThanOrEqual(best.coverage);
      // 两个值各自四舍五入，差值再比较时留一点余量
      expect(impact.loss).toBeCloseTo(best.coverage - impact.coverageWithout, 3);
    }
  });

  it('学科均衡度：各科位次接近时更高', () => {
    const balanced = recommendSubjects({
      mode: '3+3',
      subjects: [
        { subjectId: 'physics', exams: [{ rank: 100 }], candidateCount: 1000 },
        { subjectId: 'chemistry', exams: [{ rank: 110 }], candidateCount: 1000 },
        { subjectId: 'biology', exams: [{ rank: 120 }], candidateCount: 1000 },
      ],
    });
    const lopsided = recommendSubjects({
      mode: '3+3',
      subjects: [
        { subjectId: 'physics', exams: [{ rank: 10 }], candidateCount: 1000 },
        { subjectId: 'chemistry', exams: [{ rank: 900 }], candidateCount: 1000 },
        { subjectId: 'biology', exams: [{ rank: 950 }], candidateCount: 1000 },
      ],
    });
    const balancedCombo = balanced.combinations.find((c) =>
      ['physics', 'chemistry', 'biology'].every((s) => c.subjects.includes(s as SubjectId)),
    )!;
    const lopsidedCombo = lopsided.combinations.find((c) =>
      ['physics', 'chemistry', 'biology'].every((s) => c.subjects.includes(s as SubjectId)),
    )!;
    expect(balancedCombo.balance).toBeGreaterThan(lopsidedCombo.balance);
  });
});
