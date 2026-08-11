'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function DatePickerInner({ value, paramName }: { value: string; paramName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <input
      type="date"
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
        const next = new URLSearchParams(params.toString());
        next.set(paramName, e.target.value);
        router.replace(`?${next.toString()}`);
      }}
      className="rounded border border-gray-300 px-3 py-1.5 text-sm"
    />
  );
}

export function DatePicker({ value, paramName = 'date' }: { value: string; paramName?: string }) {
  return (
    <Suspense fallback={<input type="date" defaultValue={value} disabled className="rounded border border-gray-300 px-3 py-1.5 text-sm" />}>
      <DatePickerInner value={value} paramName={paramName} />
    </Suspense>
  );
}
