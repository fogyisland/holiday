'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { Meter } from './Meter';
import { SectionCard } from './SectionCard';
import type { MajorGroupOption, SubjectCombination, SubjectRecommendationResult } from './types';
import { subjectName } from './utils';

function comboSummary(combo: SubjectCombination): string {
  return `${
    combo.blockedTargets.length > 0
      ? `你的目标专业报不了 ${combo.blockedTargets.length} 个；`
      : '目标专业全部可报；'
  }全局可报专业占比 ${(combo.coverage * 100).toFixed(0)}%，模拟赋分均分 ${(
    combo.advantage * 70 +
    30
  ).toFixed(1)}，学科均衡度 ${(combo.balance * 100).toFixed(0)}%。`;
}

function ComboMeters({ combo }: { combo: SubjectCombination }) {
  return (
    <div className="mt-2 space-y-1 text-[11px]">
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
  );
}

function ComboDetails({ combo }: { combo: SubjectCombination }) {
  if (combo.dropImpact.length === 0 && combo.notes.length === 0) return null;
  return (
    <div className="mt-3 space-y-2 text-xs text-gray-700">
      {combo.dropImpact.length > 0 && (
        <p>
          边际影响：
          {combo.dropImpact
            .map(
              (item) =>
                `去掉${subjectName(item.subjectId)} 覆盖率 ${(item.coverageWithout * 100).toFixed(0)}%（-${(item.loss * 100).toFixed(0)} 个百分点）`,
            )
            .join('；')}
        </p>
      )}
      {combo.notes.length > 0 && (
        <ul className="space-y-1">
          {combo.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EmptyGuide({ onGoExam }: { onGoExam: () => void }) {
  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-xl border border-season-border bg-season-surface shadow-sm">
        <div className="bg-season-gradient px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-holiday-legal">
            选科决策指南
          </p>
          <h2 className="mt-1 text-xl font-bold text-gray-900">三步看懂推荐逻辑</h2>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-gray-700">
            在左侧填写各科位次后点击「生成选科推荐」，右侧会按综合得分给出候选组合与详细指标。
          </p>
        </div>
        <div className="grid gap-3 p-5 sm:grid-cols-3">
          {[
            {
              step: '1',
              title: '填成绩位次',
              desc: '至少填一个科目的位次（比分数更重要），可添加多次考试。',
            },
            {
              step: '2',
              title: '选目标专业',
              desc: '可按学科门类筛选 47 个专业大类，最多选 20 个；选中后以目标专业覆盖率为主。',
            },
            {
              step: '3',
              title: '看推荐组合',
              desc: '对比专业覆盖率、模拟赋分与学科均衡度，找出最适合的组合。',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-lg border border-season-border bg-season-bg/40 p-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-holiday-legal/10 text-xs font-bold text-holiday-legal">
                {item.step}
              </span>
              <p className="mt-2 text-sm font-semibold text-gray-900">{item.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-gray-600">{item.desc}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-season-border px-5 py-3">
          <button
            type="button"
            onClick={onGoExam}
            className={cn(
              'rounded-md bg-holiday-legal px-4 py-2 text-xs font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            去填写成绩位次 ↑
          </button>
        </div>
      </section>

      <SectionCard>
        <h2 className="text-base font-bold text-gray-900">评分依据</h2>
        <div className="mt-3 space-y-3 text-xs leading-relaxed text-gray-700">
          <div className="rounded-lg border border-season-border bg-season-bg/40 p-3">
            <p className="text-sm font-semibold text-gray-900">目标专业覆盖率</p>
            <p className="mt-1">
              选了目标专业后以它为主——「我能不能报想学的专业」比「能报多少专业」重要得多。
            </p>
          </div>
          <div className="rounded-lg border border-season-border bg-season-bg/40 p-3">
            <p className="text-sm font-semibold text-gray-900">全局专业覆盖率 + 学科优势</p>
            <p className="mt-1">
              先看这个组合能报多少专业大类，再看位次折算后的模拟赋分（阶梯 30–100），各科才真正可比。「选了物理没选化学」这类硬伤会在提示里直接点出来。
            </p>
          </div>
          <div className="rounded-lg border border-season-border bg-season-bg/40 p-3">
            <p className="text-sm font-semibold text-gray-900">八卦选科（可选）</p>
            <p className="mt-1">
              按出生时间排四柱给出五行倾向，单独成栏展示，属于传统文化娱乐参考，不参与主评分。
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

export function ResultPanel({
  result,
  majorGroups,
  onGoExam,
}: {
  result: SubjectRecommendationResult | null;
  majorGroups: readonly MajorGroupOption[];
  onGoExam: () => void;
}) {
  const majorName = useMemo(() => {
    const map = new Map(majorGroups.map((group) => [group.id, group.name] as const));
    return (id: string) => map.get(id) ?? id;
  }, [majorGroups]);

  if (!result) return <EmptyGuide onGoExam={onGoExam} />;

  const [topCombo, ...restCombos] = result.combinations;

  return (
    <div className="space-y-4">
      {result.bazi && (
        <SectionCard>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-gray-900">八字（文化娱乐参考）</h2>
            <span className="rounded-full border border-season-border bg-season-bg px-2.5 py-0.5 text-[11px] text-gray-600">
              不参与主评分
            </span>
          </div>
          <p className="mt-2 font-mono text-xl font-semibold text-gray-900">
            {result.bazi.pillars}
          </p>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
            {result.bazi.detail.map((pillar) => (
              <div key={pillar.name} className="rounded-lg border border-season-border bg-season-bg/50 p-2">
                <p className="text-gray-600">{pillar.name}</p>
                <p className="mt-0.5 text-base font-semibold text-gray-900">
                  {pillar.stem}
                  {pillar.branch}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-gray-700">
            五行分布：
            {Object.entries(result.bazi.elementCounts)
              .map(([element, count]) => `${element} ${count}`)
              .join('　')}
            　缺/弱：{result.bazi.weakest.join('、')}
          </p>
          <p className="mt-1 text-xs text-gray-600">{result.bazi.boundaryNote}</p>
          <p className="mt-2 text-xs text-gray-700">
            命理倾向学科：{result.bazi.suggestedSubjects.map(subjectName).join('、') || '—'}
          </p>
          <p className="mt-2 text-[11px] text-gray-600">
            八字属传统文化，本页仅作娱乐参考，不构成任何建议，也不参与主评分。
          </p>
        </SectionCard>
      )}

      <section className="overflow-hidden rounded-xl border border-season-border bg-season-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-season-border px-5 py-3.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-holiday-legal">
              Step 04 · 推荐结果
            </p>
            <h2 className="mt-0.5 text-base font-bold text-gray-900">
              推荐组合（共 {result.combinations.length} 种候选）
            </h2>
          </div>
          <span className="rounded-full bg-season-bg px-2.5 py-1 text-[11px] text-gray-600">
            按综合得分排序
          </span>
        </div>

        {topCombo && (
          <div className="border-b border-season-border bg-season-gradient p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex rounded-full bg-holiday-legal px-2.5 py-1 text-[11px] font-semibold text-white">
                  首选推荐
                </span>
                <h3 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">
                  {topCombo.label}
                </h3>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-gray-700">
                  {comboSummary(topCombo)}
                </p>
              </div>
              <div className="rounded-lg border border-season-border bg-season-surface/90 px-4 py-3 text-right shadow-sm">
                <p className="text-[11px] text-gray-600">综合得分</p>
                <p className="font-mono text-2xl font-bold text-holiday-legal">
                  {topCombo.score.toFixed(3)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-season-border bg-season-surface/85 p-3">
                <p className="text-[11px] text-gray-600">目标专业覆盖率</p>
                <p className="mt-1 font-mono text-lg font-bold text-gray-900">
                  {(topCombo.targetCoverage * 100).toFixed(0)}%
                </p>
              </div>
              <div className="rounded-lg border border-season-border bg-season-surface/85 p-3">
                <p className="text-[11px] text-gray-600">全局专业覆盖率</p>
                <p className="mt-1 font-mono text-lg font-bold text-gray-900">
                  {(topCombo.coverage * 100).toFixed(0)}%
                </p>
              </div>
              <div className="rounded-lg border border-season-border bg-season-surface/85 p-3">
                <p className="text-[11px] text-gray-600">模拟赋分均分</p>
                <p className="mt-1 font-mono text-lg font-bold text-gray-900">
                  {(topCombo.advantage * 70 + 30).toFixed(1)}
                </p>
              </div>
              <div className="rounded-lg border border-season-border bg-season-surface/85 p-3">
                <p className="text-[11px] text-gray-600">学科均衡度</p>
                <p className="mt-1 font-mono text-lg font-bold text-gray-900">
                  {(topCombo.balance * 100).toFixed(0)}%
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-season-border bg-season-surface/85 p-3 text-[11px]">
              <ComboMeters combo={topCombo} />
            </div>
            <ComboDetails combo={topCombo} />
          </div>
        )}

        <div className="divide-y divide-season-border">
          {restCombos.slice(0, 7).map((combo, index) => (
            <article key={combo.label} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-gray-900">
                  <span className="rounded bg-season-bg px-2 py-0.5 font-mono text-[11px] font-medium text-gray-600">
                    #{index + 2}
                  </span>
                  {combo.label}
                </h3>
                <span className="font-mono text-sm text-gray-700">
                  综合 {combo.score.toFixed(3)}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-gray-700 sm:text-sm">
                {comboSummary(combo)}
              </p>
              <ComboMeters combo={combo} />
              {combo.blockedTargets.length > 0 && (
                <p className="mt-1.5 text-[11px] text-holiday-legal">
                  目标专业受限：{combo.blockedTargets.map(majorName).join('、')}
                </p>
              )}
              {(combo.dropImpact.length > 0 || combo.notes.length > 0) && (
                <details className="mt-2.5 rounded-lg border border-season-border bg-season-bg/40 px-3 py-2 text-xs">
                  <summary className={cn('cursor-pointer select-none font-medium text-gray-600', FOCUS_RING)}>
                    查看指标细节与建议
                  </summary>
                  <ComboDetails combo={combo} />
                </details>
              )}
            </article>
          ))}
        </div>
      </section>

      <SectionCard>
        <h2 className="mb-3 text-base font-bold text-gray-900">各科位次分析</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {result.subjectAnalysis.map((row) => (
            <div key={row.subjectId} className="rounded-lg border border-season-border bg-season-bg/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-800">{subjectName(row.subjectId)}</p>
                <span className="rounded-full bg-season-surface px-2 py-0.5 text-[10px] text-gray-600">
                  {row.usedRank !== null ? `位次 ${row.usedRank}` : '未填位次'}
                </span>
              </div>
              {row.usedRank !== null ? (
                <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div>
                    <dt className="text-gray-600">百分位</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-gray-800">
                      {row.percentile !== null ? `前 ${((1 - row.percentile) * 100).toFixed(1)}%` : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-600">模拟赋分</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-gray-800">
                      {row.assignedScore !== null ? row.assignedScore.toFixed(1) : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-600">z 分数</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-gray-800">
                      {row.z !== null ? row.z.toFixed(2) : '—'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-2 text-[11px] text-gray-600">该科未填写位次，未参与排序。</p>
              )}
            </div>
          ))}
        </div>
        {result.notes.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg border border-season-border bg-season-bg/40 p-3 text-xs text-gray-600">
            {result.notes.map((note) => (
              <li key={note}>· {note}</li>
            ))}
          </ul>
        )}
        {result.requirements && (
          <p className="mt-2 text-[11px] text-gray-600">
            选科要求数据版本：{result.requirements.version} · {result.requirements.source}
          </p>
        )}
      </SectionCard>
    </div>
  );
}
