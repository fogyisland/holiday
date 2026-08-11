'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 输入框外观：底色跟随节气 surface，边框走 season.border；
 * 焦点环用统一的 `FOCUS_RING`，保证键盘用户在任何节气配色下都看得见焦点。
 */
const INPUT_CLASS = cn(
  'rounded border border-season-border bg-season-surface px-3 py-1.5 text-sm text-season-text',
  FOCUS_RING,
);

function DatePickerInner({
  value,
  paramName,
  basePath,
}: {
  value: string;
  paramName: string;
  basePath: string | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <input
      type="date"
      aria-label="选择日期"
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
        const next = e.target.value;
        if (basePath !== null) {
          // 路径段模式：导航到 `/basePath/YYYY-MM-DD`
          router.replace(`${basePath}/${next}`);
          return;
        }
        const sp = new URLSearchParams(params.toString());
        sp.set(paramName, next);
        router.replace(`?${sp.toString()}`);
      }}
      className={INPUT_CLASS}
    />
  );
}

export function DatePicker({
  value,
  paramName = 'date',
  basePath = null,
}: {
  value: string;
  paramName?: string;
  /**
   * 若设置，则把日期写到路径段（如 `/almanac/2026-10-01`），而非 query string。
   * 默认 `null`，维持原有 query-param 行为，向后兼容既有调用方。
   */
  basePath?: string | null;
}) {
  return (
    <Suspense fallback={<input type="date" aria-label="选择日期" defaultValue={value} disabled className={INPUT_CLASS} />}>
      <DatePickerInner value={value} paramName={paramName} basePath={basePath} />
    </Suspense>
  );
}
