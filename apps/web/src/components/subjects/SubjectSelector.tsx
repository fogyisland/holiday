'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { SaveRecordButton } from '@/components/auth/SaveRecordButton';
import { fetchCurrentUser } from '@/lib/authClient';

/**
 * 高中选科推荐界面。
 *
 * 输入：选科模式 + 各科多次考试的分数与位次 → 输出：排序后的选科组合。
 * 另有一个「八卦选科」按钮：填出生日期时间排出四柱，把五行倾向单独列出来
 * （**不混入**专业覆盖率与学科优势的评分——它是文化娱乐参考）。
 *
 * 考试数据用**表格**排版：科目是行、考试是列。这样加一次考试时列会整体右移，
 * 所有科目的同一场考试始终在同一列上——否则横向读一列时串行，
 * "这次物理考砸了"这种判断根本做不了。
 */

const SUBJECTS = [
  { id: 'physics', name: '物理' },
  { id: 'chemistry', name: '化学' },
  { id: 'biology', name: '生物' },
  { id: 'politics', name: '政治' },
  { id: 'history', name: '历史' },
  { id: 'geography', name: '地理' },
] as const;

type SubjectId = (typeof SUBJECTS)[number]['id'];

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

/** 专业大类（目标专业下拉）。 */
const MAJOR_GROUPS = [
  { id: 'computer', name: '计算机类' },
  { id: 'electronic-info', name: '电子信息类' },
  { id: 'electrical', name: '电气类' },
  { id: 'mechanical', name: '机械类' },
  { id: 'civil', name: '土木类' },
  { id: 'architecture', name: '建筑类' },
  { id: 'material', name: '材料类' },
  { id: 'chemical-engineering', name: '化工与制药类' },
  { id: 'automation', name: '自动化类' },
  { id: 'aerospace', name: '航空航天类' },
  { id: 'energy', name: '能源动力类' },
  { id: 'transport', name: '交通运输类' },
  { id: 'math', name: '数学类' },
  { id: 'physics-major', name: '物理学类' },
  { id: 'chemistry-major', name: '化学类' },
  { id: 'geography-major', name: '地理科学类' },
  { id: 'psychology', name: '心理学类' },
  { id: 'clinical-medicine', name: '临床医学类' },
  { id: 'stomatology', name: '口腔医学类' },
  { id: 'traditional-chinese', name: '中医学类' },
  { id: 'pharmacy', name: '药学类' },
  { id: 'nursing', name: '护理学类' },
  { id: 'medical-technology', name: '医学技术类' },
  { id: 'agriculture', name: '农学类' },
  { id: 'economics', name: '经济学类' },
  { id: 'finance', name: '金融学类' },
  { id: 'public-finance', name: '财政学类' },
  { id: 'law', name: '法学类' },
  { id: 'political-science', name: '政治学类' },
  { id: 'chinese-literature', name: '中国语言文学类' },
  { id: 'foreign-language', name: '外国语言文学类' },
  { id: 'news', name: '新闻传播类' },
  { id: 'history-major', name: '历史学类' },
  { id: 'philosophy', name: '哲学类' },
  { id: 'teacher-education', name: '教育学类' },
  { id: 'sports-education', name: '体育学类' },
  { id: 'business-admin', name: '工商管理类' },
  { id: 'engineering-management', name: '管理科学与工程类' },
  { id: 'logistics', name: '物流与供应链类' },
  { id: 'tourism', name: '旅游管理类' },
  { id: 'art', name: '艺术学类' },
] as const;

interface ExamCell {
  score: string;
  rank: string;
}

interface Combination {
  subjects: SubjectId[];
  label: string;
  coverage: number;
  targetCoverage: number;
  blockedTargets: string[];
  advantage: number;
  balance: number;
  dropImpact: Array<{ subjectId: SubjectId; coverageWithout: number; loss: number }>;
  score: number;
  mysticalScore: number | null;
  mysticalMatches: SubjectId[];
  notes: string[];
}

interface Recommendation {
  combinations: Combination[];
  subjectAnalysis: Array<{
    subjectId: SubjectId;
    usedRank: number | null;
    percentile: number | null;
    z: number | null;
    assignedScore: number | null;
    notes: string[];
  }>;
  bazi: {
    date: string;
    birthHour: number | null;
    pillars: string;
    detail: Array<{ name: string; stem: string; branch: string }>;
    elementCounts: Record<string, number>;
    weakest: string[];
    strongest: string;
    boundaryNote: string;
    suggestedSubjects: SubjectId[];
  } | null;
  /** 本次评估所用的选科要求数据版本与出处。 */
  requirements?: { version: string; source: string; note: string };
  notes: string[];
}

const subjectName = (id: SubjectId): string =>
  SUBJECTS.find((s) => s.id === id)?.name ?? id;

export function SubjectSelector() {
  const [mode, setMode] = useState<'3+3' | '3+1+2'>('3+1+2');
  const [firstChoice, setFirstChoice] = useState<'physics' | 'history'>('physics');
  /** 每科每场考试的两个输入（预分配 6 列，保证切换场次时输入状态完整）。 */
  const [cells, setCells] = useState<Record<string, ExamCell[]>>(() =>
    Object.fromEntries(
      SUBJECTS.map((subject) => [
        subject.id,
        Array.from({ length: 6 }, () => ({ score: '', rank: '' })),
      ]),
    ),
  );
  /** 考试场次（所有科目共用，保证列对齐）。 */
  const [examCount, setExamCount] = useState(1);
  const [rankStrategy, setRankStrategy] = useState<'best' | 'latest' | 'average'>('average');
  const [defaultCount, setDefaultCount] = useState('1000');
  const [targets, setTargets] = useState<string[]>([]);
  const [result, setResult] = useState<Recommendation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [baziOpen, setBaziOpen] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [birthHour, setBirthHour] = useState('');
  /** 登录态：只有登录用户才给「保存到个人中心」的按钮。 */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  // 登录态只影响是否给保存按钮，读一次就够（与顶栏、登录引导条共用同一个请求）。
  useEffect(() => {
    let cancelled = false;
    void fetchCurrentUser()
      .then((user) => {
        if (!cancelled) setSignedIn(user !== null);
      })
      .catch(() => {
        if (!cancelled) setSignedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setCell = useCallback(
    (subjectId: SubjectId, examIndex: number, patch: Partial<ExamCell>) => {
      setCells((prev) => {
        const row = [...(prev[subjectId] ?? [])];
        while (row.length < 6) row.push({ score: '', rank: '' });
        row[examIndex] = { ...(row[examIndex] ?? { score: '', rank: '' }), ...patch };
        return { ...prev, [subjectId]: row };
      });
    },
    [],
  );

  const addExam = useCallback(() => {
    // 每科固定留 6 列的空位，加/减考试只改列数——这样同一场考试在所有科目
    // 始终落在同一列，横向读一列不会串行。
    setExamCount((count) => Math.min(count + 1, 6));
  }, []);

  const removeExam = useCallback(() => {
    // updater 必须是**纯函数**：React 19 的 StrictMode 会调用两次 updater
    // 来暴露不纯逻辑，在里面 setCells 会触发「渲染期更新」警告并可能与
    // 另一次更新打架。所以先把新的场次数算出来，再依次设置两个 state。
    const next = Math.max(1, examCount - 1);
    setExamCount(next);
    // 把被删掉那一列的值清掉，避免下次加回来时残留旧数据。
    // 被删掉的是**最后一列**（下标 examCount - 1），不是还留着的那一列。
    const removedIndex = examCount - 1;
    setCells((prev) => {
      const updated: Record<string, ExamCell[]> = {};
      for (const subject of SUBJECTS) {
        const row = [...(prev[subject.id] ?? [])];
        while (row.length < 6) row.push({ score: '', rank: '' });
        row[removedIndex] = { score: '', rank: '' };
        updated[subject.id] = row;
      }
      return updated;
    });
  }, [examCount]);

  const toggleTarget = useCallback((id: string) => {
    setTargets((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  }, []);

  const examLabels = useMemo(
    () => Array.from({ length: examCount }, (_, i) => `第 ${i + 1} 次`),
    [examCount],
  );

  async function run(withBazi: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const subjects = SUBJECTS.map((subject) => {
        const row = cells[subject.id] ?? [];
        return {
          subjectId: subject.id,
          exams: row
            .filter((cell) => cell.rank.trim() || cell.score.trim())
            .map((cell) => ({
              score: cell.score.trim() ? Number(cell.score) : null,
              rank: cell.rank.trim() ? Number(cell.rank) : null,
            })),
          // 高一各科人数一致，不逐科指定，统一用全校参考人数。
          candidateCount: null,
        };
      }).filter((s) => s.exams.length > 0);

      const res = await fetch('/api/v1/subjects/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          firstChoice: mode === '3+1+2' ? firstChoice : undefined,
          subjects,
          rankStrategy,
          defaultCandidateCount: Number(defaultCount) || undefined,
          targetGroups: targets.length > 0 ? targets : undefined,
          bazi:
            withBazi && birthDate
              ? { date: birthDate, hour: birthHour.trim() ? Number(birthHour) : null }
              : null,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: Recommendation;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `计算失败（${res.status}）`);
      }
      setResult(body.data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : '计算失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      {/* 输入 */}
      <div className="space-y-4">
        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">选科模式</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as '3+3' | '3+1+2')}
                className={INPUT_CLASS}
              >
                <option value="3+1+2">3+1+2（首选物理/历史 + 再选两门）</option>
                <option value="3+3">3+3（六选三）</option>
              </select>
            </label>
            {mode === '3+1+2' && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">首选科目</span>
                <select
                  value={firstChoice}
                  onChange={(e) => setFirstChoice(e.target.value as 'physics' | 'history')}
                  className={INPUT_CLASS}
                >
                  <option value="physics">物理</option>
                  <option value="history">历史</option>
                </select>
              </label>
            )}
            <label className="block text-sm">
              <span className="mb-1 block font-medium">位次取值</span>
              <select
                value={rankStrategy}
                onChange={(e) => setRankStrategy(e.target.value as 'best' | 'latest' | 'average')}
                className={INPUT_CLASS}
              >
                <option value="average">各次取平均（推荐）</option>
                <option value="best">取最好的一次</option>
                <option value="latest">取最近一次</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">全校参考人数</span>
              <input
                type="number"
                min={1}
                value={defaultCount}
                onChange={(e) => setDefaultCount(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-gray-600">
            校内考试的<strong>位次</strong>是「本校该科选考学生」里的排名，换算百分位要用
            <strong>全校</strong>的人数作分母（不是全省）。高一各科人数一致，只填一个全校人数即可。
            <br />
            有多场考试时默认<strong>各次百分位取平均</strong>——比「挑最好一次」稳（不会被一次失常拉低），
            比「挑最近一次」抗噪。
            <br />
            学科优势用<strong>模拟赋分</strong>（阶梯赋分 30–100）算，各科才真正可比；
            正式赋分按省内位次折算，那是招生录取口径。
          </p>
        </section>

        {/* 目标专业 */}
        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <h2 className="text-base font-bold">目标专业（可选）</h2>
          <p className="mt-1 text-xs text-gray-600">
            选了目标专业后，排序会改成以
            <strong>目标专业覆盖率</strong>为主——「我能不能报想学的专业」比「能报多少专业」重要得多。
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MAJOR_GROUPS.map((group) => {
              const on = targets.includes(group.id);
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => toggleTarget(group.id)}
                  className={cn(
                    'rounded border px-2 py-1 text-xs transition',
                    on
                      ? 'border-holiday-legal bg-holiday-legal/10 font-semibold text-holiday-legal'
                      : 'border-season-border text-gray-700 hover:border-season-accent',
                    FOCUS_RING,
                  )}
                >
                  {group.name}
                </button>
              );
            })}
          </div>
          {targets.length > 0 && (
            <p className="mt-2 text-xs text-gray-700">
              已选：{targets.map((id) => MAJOR_GROUPS.find((g) => g.id === id)?.name ?? id).join('、')}
            </p>
          )}
        </section>

        {/* 考试数据（表格，列对齐） */}
        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-bold">各科考试数据</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={addExam}
                disabled={examCount >= 6}
                className="rounded border border-season-border px-2 py-1 text-xs hover:border-season-accent disabled:opacity-50"
              >
                + 一次考试
              </button>
              {examCount > 1 && (
                <button
                  type="button"
                  onClick={removeExam}
                  className="rounded border border-season-border px-2 py-1 text-xs hover:border-season-accent"
                >
                  − 一次考试
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th scope="col" className="w-16 border-b border-season-border pb-1 text-left font-medium">
                    科目
                  </th>
                  {examLabels.map((label) => (
                    <th
                      key={label}
                      scope="col"
                      colSpan={2}
                      className="border-b border-season-border pb-1 text-center font-medium text-gray-600"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
                <tr>
                  <th scope="col" className="pb-1" />
                  {examLabels.map((label) => (
                    <Fragment key={label}>
                      <th scope="col" className="pb-1 text-center text-xs font-normal text-gray-600">
                        分数
                      </th>
                      <th scope="col" className="pb-1 text-center text-xs font-normal text-gray-600">
                        位次
                      </th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SUBJECTS.map((subject) => (
                  <tr key={subject.id}>
                    <th scope="row" className="border-b border-season-border py-1 text-left font-medium">
                      {subject.name}
                    </th>
                    {examLabels.map((label, examIndex) => {
                      const cell = cells[subject.id]?.[examIndex] ?? { score: '', rank: '' };
                      return (
                        <Fragment key={`${subject.id}-${examIndex}`}>
                          <td className="border-b border-season-border px-1 py-1">
                            <input
                              type="number"
                              value={cell.score}
                              onChange={(e) =>
                                setCell(subject.id, examIndex, { score: e.target.value })
                              }
                              className="w-full min-w-[4rem] rounded border border-season-border bg-season-surface px-2 py-1 text-sm"
                              aria-label={`${subject.name} ${label} 分数`}
                            />
                          </td>
                          <td className="border-b border-season-border px-1 py-1">
                            <input
                              type="number"
                              value={cell.rank}
                              onChange={(e) =>
                                setCell(subject.id, examIndex, { rank: e.target.value })
                              }
                              className="w-full min-w-[4rem] rounded border border-season-border bg-season-surface px-2 py-1 text-sm"
                              aria-label={`${subject.name} ${label} 位次`}
                            />
                          </td>
                        </Fragment>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void run(false)}
              disabled={busy}
              className={cn(
                'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
                FOCUS_RING,
              )}
            >
              {busy ? '计算中…' : '生成选科推荐'}
            </button>
            <button
              type="button"
              onClick={() => setBaziOpen((open) => !open)}
              className={cn(
                'rounded border border-season-border px-4 py-2.5 text-sm transition hover:border-season-accent',
                FOCUS_RING,
              )}
            >
              八卦选科
            </button>
          </div>

          <div className="mt-3">
            {signedIn ? (
              <SaveRecordButton
                kind="subjects"
                title={`选科推荐 ${mode}（${mode === '3+1+2' ? `首选${subjectName(firstChoice)}` : '六选三'}）`}
                input={{ mode, firstChoice, rankStrategy, defaultCount, targets, cells }}
                result={
                  result
                    ? {
                        best: result.combinations[0]?.label ?? null,
                        combinations: result.combinations.map((c) => c.label),
                      }
                    : null
                }
              />
            ) : signedIn === false ? (
              <p className="text-xs text-gray-600">
                登录后可把选科推荐与成绩记录保存到个人中心。
              </p>
            ) : null}
          </div>

          {baziOpen && (
            <div className="mt-3 rounded border border-season-border bg-season-bg p-3">
              <p className="mb-2 text-xs text-gray-700">
                填出生日期与时辰排出四柱，五行倾向会<strong>单独列出</strong>，不混入专业覆盖率与学科优势的评分。
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">出生日期</span>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">出生小时</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    placeholder="不填按子时"
                    value={birthHour}
                    onChange={(e) => setBirthHour(e.target.value)}
                    className={cn(INPUT_CLASS, 'w-32')}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void run(true)}
                  disabled={busy || !birthDate}
                  className={cn(
                    'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
                    FOCUS_RING,
                  )}
                >
                  按八字生成
                </button>
              </div>
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
            {error}
          </p>
        )}
      </div>

      {/* 结果 */}
      <div>
        {result ? (
          <div className="space-y-4">
            {result.bazi && (
              <section className="rounded-lg border border-season-border bg-season-surface p-4">
                <h2 className="text-base font-bold">八字（文化娱乐参考）</h2>
                <p className="mt-1 font-mono text-lg">{result.bazi.pillars}</p>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center text-xs">
                  {result.bazi.detail.map((pillar) => (
                    <div key={pillar.name} className="rounded bg-season-bg p-2">
                      <p className="text-gray-600">{pillar.name}</p>
                      <p className="text-base font-semibold">
                        {pillar.stem}
                        {pillar.branch}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-gray-700">
                  五行分布：
                  {Object.entries(result.bazi.elementCounts)
                    .map(([element, count]) => `${element} ${count}`)
                    .join('　')}
                  　缺/弱：{result.bazi.weakest.join('、')}
                </p>
                <p className="mt-1 text-xs text-gray-600">{result.bazi.boundaryNote}</p>
                <p className="mt-2 text-xs text-gray-700">
                  命理倾向学科：
                  {result.bazi.suggestedSubjects.map(subjectName).join('、') || '—'}
                </p>
                <p className="mt-2 text-xs text-gray-600">
                  八字属传统文化，本页仅作娱乐参考，不构成任何建议，也不参与主评分。
                </p>
              </section>
            )}

            <section className="space-y-3">
              <h2 className="text-base font-bold">
                推荐组合（按综合得分排序，共 {result.combinations.length} 种候选）
              </h2>
              {result.combinations.slice(0, 8).map((combo, index) => (
                <article
                  key={combo.label}
                  className={cn(
                    'rounded-lg border bg-season-surface p-4',
                    index === 0 ? 'border-holiday-legal' : 'border-season-border',
                  )}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-lg font-bold">
                      {index === 0 && <span className="mr-2 text-holiday-legal">推荐</span>}
                      {combo.label}
                    </h3>
                    <span className="font-mono text-sm text-gray-700">
                      综合 {combo.score.toFixed(3)}
                    </span>
                  </div>

                  {/* 一句话结论：为什么排这个位置 */}
                  <p className="mt-1 text-sm text-gray-800">
                    {combo.blockedTargets.length > 0
                      ? `你的目标专业报不了 ${combo.blockedTargets.length} 个；`
                      : '目标专业全部可报；'}
                    全局可报专业占比 {(combo.coverage * 100).toFixed(0)}%，
                    模拟赋分均分 {(combo.advantage * 70 + 30).toFixed(1)}，
                    学科均衡度 {(combo.balance * 100).toFixed(0)}%。
                  </p>

                  <div className="mt-2 space-y-1 text-xs">
                    <Meter
                      label="目标专业覆盖率"
                      value={combo.targetCoverage}
                      hint={combo.blockedTargets.length > 0 ? '有目标专业报不了' : undefined}
                    />
                    <Meter label="全局专业覆盖率" value={combo.coverage} />
                    <Meter
                      label="学科优势（模拟赋分）"
                      value={combo.advantage}
                      hint={`均分 ${(combo.advantage * 70 + 30).toFixed(1)}`}
                    />
                    <Meter label="学科均衡度" value={combo.balance} />
                    {combo.mysticalScore !== null && (
                      <Meter
                        label="命理倾向（仅参考）"
                        value={combo.mysticalScore}
                        hint={combo.mysticalMatches.map(subjectName).join('、')}
                      />
                    )}
                  </div>

                  {/* 边际影响：去掉某科会怎样 */}
                  {combo.dropImpact.length > 0 && (
                    <p className="mt-2 text-xs text-gray-700">
                      边际影响：
                      {combo.dropImpact
                        .map(
                          (d) =>
                            `去掉${subjectName(d.subjectId)} 覆盖率 ${(d.coverageWithout * 100).toFixed(0)}%（-${(d.loss * 100).toFixed(0)} 个百分点）`,
                        )
                        .join('；')}
                    </p>
                  )}

                  {combo.notes.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-gray-700">
                      {combo.notes.map((note) => (
                        <li key={note}>· {note}</li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </section>

            <section className="rounded-lg border border-season-border bg-season-surface p-4">
              <h2 className="mb-2 text-base font-bold">各科位次分析</h2>
              <ul className="space-y-1 text-sm text-gray-700">
                {result.subjectAnalysis.map((row) => (
                  <li key={row.subjectId}>
                    {subjectName(row.subjectId)}：
                    {row.usedRank !== null ? (
                      <>
                        位次 {row.usedRank}
                        {row.percentile !== null &&
                          `（前 ${((1 - row.percentile) * 100).toFixed(1)}%）`}
                        {row.assignedScore !== null &&
                          ` · 模拟赋分 ${row.assignedScore.toFixed(1)}`}
                        {row.z !== null && ` · z=${row.z.toFixed(2)}`}
                      </>
                    ) : (
                      '未填位次'
                    )}
                  </li>
                ))}
              </ul>
              <ul className="mt-3 space-y-1 text-xs text-gray-600">
                {result.notes.map((note) => (
                  <li key={note}>· {note}</li>
                ))}
              </ul>
              {result.requirements && (
                <p className="mt-2 text-xs text-gray-600">
                  选科要求数据版本：{result.requirements.version} ·{' '}
                  {result.requirements.source}
                </p>
              )}
            </section>
          </div>
        ) : (
          <div className="rounded-lg border border-season-border bg-season-surface p-5 text-sm leading-relaxed text-gray-700">
            <h2 className="mb-2 text-base font-bold text-gray-900">怎么用</h2>
            <p>
              左边填各科<strong>位次</strong>（比分数重要，赋分按位次折算），点「生成选科推荐」。
            </p>
            <p className="mt-2">
              排序看两个数：<strong>目标专业覆盖率</strong>（你填了目标专业时以它为主）与
              <strong>全局专业覆盖率</strong>；再配<strong>学科优势</strong>（模拟赋分，各科可比）。
              「选了物理没选化学」这类硬伤会在提示里直接点出来。
            </p>
            <p className="mt-2">
              想要额外一份参考，可以点「八卦选科」——它按出生时间排四柱给出五行倾向，
              但那部分<strong>单独成栏</strong>，不参与主评分。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Meter({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
}) {
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="w-32 shrink-0 text-gray-700">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded bg-season-bg">
        <span
          className="block h-full rounded bg-holiday-legal/70"
          style={{ width: `${percent}%` }}
        />
      </span>
      <span className="w-12 shrink-0 text-right font-mono text-gray-800">{percent}%</span>
      {hint && <span className="shrink-0 text-gray-600">{hint}</span>}
    </div>
  );
}
