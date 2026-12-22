'use client';

import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { SectionCard, StepHeader } from './SectionCard';
import type { RankStrategy, SelectionMode } from './types';
import { subjectName } from './utils';

const INPUT_CLASS = cn(
  'w-full rounded-md border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

export function SubjectModePanel({
  mode,
  onModeChange,
  firstChoice,
  onFirstChoiceChange,
  rankStrategy,
  onRankStrategyChange,
  defaultCount,
  onDefaultCountChange,
}: {
  mode: SelectionMode;
  onModeChange: (mode: SelectionMode) => void;
  firstChoice: 'physics' | 'history';
  onFirstChoiceChange: (choice: 'physics' | 'history') => void;
  rankStrategy: RankStrategy;
  onRankStrategyChange: (strategy: RankStrategy) => void;
  defaultCount: string;
  onDefaultCountChange: (value: string) => void;
}) {
  return (
    <SectionCard>
      <StepHeader
        step="Step 01"
        title="选科模式与计算口径"
        aside={
          <span className="rounded-full border border-season-border bg-season-bg/60 px-2.5 py-1 text-[11px] text-gray-600">
            {mode === '3+1+2' ? `3+1+2 · 首选${subjectName(firstChoice)}` : '3+3 · 六选三'}
          </span>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-700">选科模式</p>
          <div role="group" aria-label="选科模式" className="grid grid-cols-2 gap-2">
            {(
              [
                { value: '3+1+2', title: '3+1+2', hint: '首选物理/历史 + 再选两门' },
                { value: '3+3', title: '3+3', hint: '六门任选三门' },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={mode === item.value}
                onClick={() => onModeChange(item.value)}
                className={cn(
                  'rounded-lg border px-3 py-2.5 text-left transition',
                  mode === item.value
                    ? 'border-holiday-legal bg-holiday-legal/5 text-season-text shadow-sm'
                    : 'border-season-border text-gray-700 hover:border-season-accent',
                  FOCUS_RING,
                )}
              >
                <span className="block text-sm font-semibold">{item.title}</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-gray-600">
                  {item.hint}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-700">首选科目</p>
          {mode === '3+1+2' ? (
            <div role="group" aria-label="首选科目" className="grid grid-cols-2 gap-2">
              {(['physics', 'history'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={firstChoice === value}
                  onClick={() => onFirstChoiceChange(value)}
                  className={cn(
                    'rounded-lg border px-3 py-2.5 text-sm font-semibold transition',
                    firstChoice === value
                      ? 'border-holiday-legal bg-holiday-legal/5 text-holiday-legal shadow-sm'
                      : 'border-season-border text-gray-700 hover:border-season-accent',
                    FOCUS_RING,
                  )}
                >
                  {subjectName(value)}
                </button>
              ))}
            </div>
          ) : (
            <p className="flex min-h-[3.5rem] items-center rounded-lg border border-dashed border-season-border px-3 text-xs text-gray-600">
              3+3 模式不区分首选科目，直接六选三
            </p>
          )}
        </div>

        <label className="block text-sm">
          <span className="mb-1.5 block text-xs font-medium text-gray-700">位次取值规则</span>
          <select
            value={rankStrategy}
            onChange={(e) => onRankStrategyChange(e.target.value as RankStrategy)}
            className={INPUT_CLASS}
          >
            <option value="average">各次取平均（推荐）</option>
            <option value="best">取最好的一次</option>
            <option value="latest">取最近一次</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-xs font-medium text-gray-700">全校参考人数</span>
          <input
            type="number"
            min={1}
            max={2_000_000}
            value={defaultCount}
            onChange={(e) => onDefaultCountChange(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <details className="mt-4 rounded-lg border border-season-border bg-season-bg/50 p-3 text-[11px] leading-relaxed text-gray-600">
        <summary className={cn('cursor-pointer select-none font-medium text-gray-700', FOCUS_RING)}>
          计算口径说明：位次 / 多场考试 / 模拟赋分
        </summary>
        <div className="mt-2 space-y-1">
          <p>
            <strong className="text-gray-800">位次怎么填：</strong>
            校内考试位次是「本校该科选考学生」里的排名，换算百分位要用全校人数作分母（不是全省）。高一各科人数一致，只填一个全校人数即可。
          </p>
          <p>
            <strong className="text-gray-800">多场考试：</strong>
            默认各次百分位取平均，比「挑最好一次」稳、比「挑最近一次」抗噪。
          </p>
          <p>
            <strong className="text-gray-800">模拟赋分：</strong>
            阶梯赋分 30–100，让各科真正可比；正式赋分按省内位次折算。
          </p>
        </div>
      </details>
    </SectionCard>
  );
}
