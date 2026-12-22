'use client';

import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { SelectionMode } from './types';
import { subjectName } from './utils';

export function StepProgress({
  mode,
  firstChoice,
  targetCount,
  filledSubjects,
  resultCount,
  draftSavedAt,
  onReset,
}: {
  mode: SelectionMode;
  firstChoice: 'physics' | 'history';
  targetCount: number;
  filledSubjects: number;
  resultCount: number;
  draftSavedAt: number | null;
  onReset: () => void;
}) {
  const steps = [
    {
      id: 1,
      title: '模式与口径',
      detail: mode === '3+1+2' ? `3+1+2 · 首选${subjectName(firstChoice)}` : '3+3 · 六选三',
      done: true,
      optional: false,
    },
    {
      id: 2,
      title: '目标专业',
      detail: targetCount > 0 ? `已选 ${targetCount} 个` : '可选',
      done: targetCount > 0,
      optional: true,
    },
    {
      id: 3,
      title: '成绩位次',
      detail: filledSubjects > 0 ? `已填 ${filledSubjects} 科` : '待填写',
      done: filledSubjects > 0,
      optional: false,
    },
    {
      id: 4,
      title: '推荐结果',
      detail: resultCount > 0 ? `${resultCount} 种组合` : '待生成',
      done: resultCount > 0,
      optional: false,
    },
  ];

  return (
    <div className="rounded-xl border border-season-border bg-season-surface p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-semibold text-gray-700">选科流程</p>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-600">
          {draftSavedAt && <span>草稿已自动保存</span>}
          <button
            type="button"
            onClick={onReset}
            className={cn(
              'rounded-md border border-season-border px-2 py-1 text-gray-600 transition hover:border-holiday-legal hover:text-holiday-legal',
              FOCUS_RING,
            )}
          >
            清空重填
          </button>
        </div>
      </div>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((step) => (
          <li
            key={step.id}
            className={cn(
              'flex items-start gap-2.5 rounded-lg border px-3 py-2.5',
              step.done
                ? 'border-holiday-yi/30 bg-holiday-yi/5'
                : step.optional
                  ? 'border-season-border bg-season-bg/40'
                  : 'border-season-border bg-season-bg/20',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                step.done
                  ? 'bg-holiday-yi text-white'
                  : 'border border-season-border bg-season-surface text-gray-600',
              )}
            >
              {step.done ? '✓' : step.id}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-gray-900">{step.title}</p>
              <p className="mt-0.5 truncate text-[11px] text-gray-600">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
