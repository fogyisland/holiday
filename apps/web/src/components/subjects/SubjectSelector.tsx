'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { SaveRecordButton } from '@/components/auth/SaveRecordButton';
import { BaziPanel } from './BaziPanel';
import { ExamTable } from './ExamTable';
import { MajorGoalPanel } from './MajorGoalPanel';
import { ResultPanel } from './ResultPanel';
import { SectionCard, StepHeader } from './SectionCard';
import { SubjectModePanel } from './SubjectModePanel';
import { StepProgress } from './StepProgress';
import { subjectName } from './utils';
import { useSubjectRecommendation } from './useSubjectRecommendation';

/**
 * 高中选科推荐工作台。
 *
 * 结构：容器（本组件）+ useSubjectRecommendation 状态 Hook +
 * 左侧 Step 01~03 输入面板 + 右侧 Step 04 结果面板。
 * 支持草稿自动保存、输入校验高亮、专业门类筛选与移动端结果自动滚动。
 */
export function SubjectSelector() {
  const {
    mode,
    setMode,
    firstChoice,
    setFirstChoice,
    cells,
    setCell,
    examCount,
    addExam,
    removeExam,
    rankStrategy,
    setRankStrategy,
    defaultCount,
    setDefaultCount,
    targets,
    toggleTarget,
    clearTargets,
    majorGroups,
    result,
    busy,
    error,
    invalidCells,
    birthDate,
    setBirthDate,
    birthHour,
    setBirthHour,
    signedIn,
    examLabels,
    filledSubjectCount,
    draftSavedAt,
    run,
    resetAll,
  } = useSubjectRecommendation();

  const [baziOpen, setBaziOpen] = useState(false);
  const examSectionRef = useRef<HTMLDivElement>(null);
  const resultSectionRef = useRef<HTMLDivElement>(null);

  async function handleRun(withBazi: boolean) {
    const ok = await run(withBazi);
    if (
      ok &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 1023px)').matches
    ) {
      resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleReset() {
    if (typeof window !== 'undefined') {
      try {
        if (typeof window.confirm === 'function' && !window.confirm('确定清空所有已填成绩与选项？')) {
          return;
        }
      } catch {
        // 某些内嵌环境不支持 confirm，直接清空
      }
    }
    resetAll();
  }

  return (
    <div className="space-y-4">
      <StepProgress
        mode={mode}
        firstChoice={firstChoice}
        targetCount={targets.length}
        filledSubjects={filledSubjectCount}
        resultCount={result?.combinations.length ?? 0}
        draftSavedAt={draftSavedAt}
        onReset={handleReset}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="min-w-0 space-y-4">
          <SubjectModePanel
            mode={mode}
            onModeChange={setMode}
            firstChoice={firstChoice}
            onFirstChoiceChange={setFirstChoice}
            rankStrategy={rankStrategy}
            onRankStrategyChange={setRankStrategy}
            defaultCount={defaultCount}
            onDefaultCountChange={setDefaultCount}
          />

          <MajorGoalPanel
            majorGroups={majorGroups}
            targets={targets}
            onToggleTarget={toggleTarget}
            onClearTargets={clearTargets}
          />

          <div ref={examSectionRef} className="scroll-mt-4">
            <SectionCard>
              <StepHeader
                step="Step 03"
                title="各科考试数据"
                description="至少填写一个科目的位次或分数；可添加多次考试，位次取值规则见 Step 01。"
              />

              <ExamTable
                cells={cells}
                examLabels={examLabels}
                examCount={examCount}
                onSetCell={setCell}
                onAddExam={addExam}
                onRemoveExam={removeExam}
                invalidCells={invalidCells}
                filledSubjectCount={filledSubjectCount}
              />

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRun(false)}
                  disabled={busy}
                  className={cn(
                    'rounded-md bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-90 disabled:opacity-60',
                    FOCUS_RING,
                  )}
                >
                  {busy ? '计算中…' : '生成选科推荐'}
                </button>
                <button
                  type="button"
                  onClick={() => setBaziOpen((open) => !open)}
                  aria-expanded={baziOpen}
                  className={cn(
                    'rounded-md border border-season-border bg-season-surface px-4 py-2.5 text-sm text-gray-700 transition hover:border-season-accent',
                    FOCUS_RING,
                  )}
                >
                  八卦选科（娱乐）
                </button>
                <span className="text-[11px] text-gray-600">无需注册即可使用</span>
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
                            combinations: result.combinations.map((combo) => combo.label),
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
                <BaziPanel
                  birthDate={birthDate}
                  onBirthDateChange={setBirthDate}
                  birthHour={birthHour}
                  onBirthHourChange={setBirthHour}
                  onGenerate={() => void handleRun(true)}
                  busy={busy}
                />
              )}
            </SectionCard>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-holiday-legal/40 bg-holiday-legal/5 p-3 text-sm text-holiday-legal"
            >
              {error}
            </p>
          )}
        </div>

        <div ref={resultSectionRef} className="min-w-0 scroll-mt-4">
          <ResultPanel
            result={result}
            majorGroups={majorGroups}
            onGoExam={() =>
              examSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          />
        </div>
      </div>
    </div>
  );
}
