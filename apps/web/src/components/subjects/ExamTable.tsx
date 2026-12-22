'use client';

import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { ExamCell, SubjectId } from './types';
import { cellKey, MAX_EXAMS, SUBJECTS } from './utils';

const CELL_INPUT_CLASS = cn(
  'w-full min-w-[4.5rem] rounded-md border border-season-border bg-season-surface px-2 py-1.5 text-sm text-season-text placeholder:text-gray-600 focus:border-season-accent',
  FOCUS_RING,
);

export function ExamTable({
  cells,
  examLabels,
  examCount,
  onSetCell,
  onAddExam,
  onRemoveExam,
  invalidCells,
  filledSubjectCount,
}: {
  cells: Record<string, ExamCell[]>;
  examLabels: string[];
  examCount: number;
  onSetCell: (subjectId: SubjectId, examIndex: number, patch: Partial<ExamCell>) => void;
  onAddExam: () => void;
  onRemoveExam: () => void;
  invalidCells: Record<string, boolean>;
  filledSubjectCount: number;
}) {
  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-600">
          已填写 <strong className="text-gray-800">{filledSubjectCount}</strong> 个科目 · 位次比分数更重要（赋分按位次折算）
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onAddExam}
            disabled={examCount >= MAX_EXAMS}
            className={cn(
              'rounded-md border border-season-border px-2.5 py-1.5 text-xs text-gray-700 transition hover:border-season-accent disabled:opacity-50',
              FOCUS_RING,
            )}
          >
            + 一次考试
          </button>
          {examCount > 1 && (
            <button
              type="button"
              onClick={onRemoveExam}
              className={cn(
                'rounded-md border border-season-border px-2.5 py-1.5 text-xs text-gray-700 transition hover:border-season-accent',
                FOCUS_RING,
              )}
            >
              − 一次考试
            </button>
          )}
        </div>
      </div>

      <p className="mb-1.5 text-[11px] text-gray-600 sm:hidden">表格可左右滑动查看多次考试 →</p>

      <div className="overflow-x-auto rounded-lg border border-season-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-season-bg/70">
              <th
                scope="col"
                className="sticky left-0 z-10 w-[4.5rem] border-b border-season-border bg-season-bg/95 px-3 py-2 text-left text-xs font-semibold text-gray-700"
              >
                科目
              </th>
              {examLabels.map((label) => (
                <th
                  key={label}
                  scope="col"
                  colSpan={2}
                  className="border-b border-season-border px-2 py-2 text-center text-xs font-semibold text-gray-700"
                >
                  {label}
                </th>
              ))}
            </tr>
            <tr className="bg-season-bg/30">
              <th scope="col" className="sticky left-0 z-10 bg-season-bg/60" />
              {examLabels.map((label) => (
                <Fragment key={label}>
                  <th
                    scope="col"
                    className="px-2 pb-1.5 text-center text-[11px] font-normal text-gray-600"
                  >
                    分数
                  </th>
                  <th
                    scope="col"
                    className="px-2 pb-1.5 text-center text-[11px] font-normal text-gray-600"
                  >
                    位次
                  </th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {SUBJECTS.map((subject) => (
              <tr key={subject.id} className="transition hover:bg-season-bg/30">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-season-border bg-season-surface px-3 py-1.5 text-left font-medium text-gray-800"
                >
                  {subject.name}
                </th>
                {examLabels.map((label, examIndex) => {
                  const cell = cells[subject.id]?.[examIndex] ?? { score: '', rank: '' };
                  const scoreInvalid = Boolean(invalidCells[cellKey(subject.id, examIndex, 'score')]);
                  const rankInvalid = Boolean(invalidCells[cellKey(subject.id, examIndex, 'rank')]);
                  return (
                    <Fragment key={`${subject.id}-${examIndex}`}>
                      <td className="border-b border-season-border px-1.5 py-1.5">
                        <input
                          type="number"
                          value={cell.score}
                          onChange={(e) => onSetCell(subject.id, examIndex, { score: e.target.value })}
                          placeholder="分数"
                          aria-invalid={scoreInvalid || undefined}
                          className={cn(
                            CELL_INPUT_CLASS,
                            scoreInvalid && 'border-holiday-legal bg-holiday-legal/5',
                          )}
                          aria-label={`${subject.name} ${label} 分数`}
                        />
                      </td>
                      <td className="border-b border-season-border px-1.5 py-1.5">
                        <input
                          type="number"
                          value={cell.rank}
                          onChange={(e) => onSetCell(subject.id, examIndex, { rank: e.target.value })}
                          placeholder="位次"
                          aria-invalid={rankInvalid || undefined}
                          className={cn(
                            CELL_INPUT_CLASS,
                            rankInvalid && 'border-holiday-legal bg-holiday-legal/5',
                          )}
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
    </div>
  );
}
