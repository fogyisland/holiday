'use client';

import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

const INPUT_CLASS = cn(
  'w-full rounded-md border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

export function BaziPanel({
  birthDate,
  onBirthDateChange,
  birthHour,
  onBirthHourChange,
  onGenerate,
  busy,
}: {
  birthDate: string;
  onBirthDateChange: (value: string) => void;
  birthHour: string;
  onBirthHourChange: (value: string) => void;
  onGenerate: () => void;
  busy: boolean;
}) {
  return (
    <div className="mt-4 rounded-lg border border-season-border bg-season-bg/50 p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-xs leading-relaxed text-gray-700">
          填出生日期与时辰排出四柱，五行倾向会<strong>单独列出</strong>，不混入专业覆盖率与学科优势的评分。
        </p>
        <span className="shrink-0 rounded-full border border-season-border bg-season-surface px-2 py-0.5 text-[10px] text-gray-600">
          仅娱乐参考
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-gray-700">出生日期</span>
          <input
            type="date"
            value={birthDate}
            onChange={(e) => onBirthDateChange(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-gray-700">出生小时</span>
          <input
            type="number"
            min={0}
            max={23}
            placeholder="不填按子时"
            value={birthHour}
            onChange={(e) => onBirthHourChange(e.target.value)}
            className={cn(INPUT_CLASS, 'w-32')}
          />
        </label>
        <button
          type="button"
          onClick={onGenerate}
          disabled={busy || !birthDate}
          className={cn(
            'rounded-md bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
            FOCUS_RING,
          )}
        >
          按八字生成
        </button>
      </div>
    </div>
  );
}
