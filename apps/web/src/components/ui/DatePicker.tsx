'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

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
      className="rounded border border-gray-300 px-3 py-1.5 text-sm"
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
    <Suspense fallback={<input type="date" defaultValue={value} disabled className="rounded border border-gray-300 px-3 py-1.5 text-sm" />}>
      <DatePickerInner value={value} paramName={paramName} basePath={basePath} />
    </Suspense>
  );
}
