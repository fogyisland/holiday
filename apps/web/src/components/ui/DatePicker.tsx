'use client';

import { useRouter, useSearchParams } from 'next/navigation';

/**
 * DatePicker
 *
 * NOTE: This client component uses `useSearchParams()` from `next/navigation`.
 * In Next.js 15 it must be rendered inside a React `<Suspense>` boundary,
 * otherwise the build/runtime throws. Pages that mount this component should
 * wrap it like:
 *
 *   <Suspense fallback={null}>
 *     <DatePicker value={...} />
 *   </Suspense>
 */
export function DatePicker({ value, paramName = 'date' }: { value: string; paramName?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <input
      type="date"
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
        const next = new URLSearchParams(params.toString());
        next.set(paramName, e.target.value);
        router.push(`?${next.toString()}`);
      }}
      className="rounded border border-gray-300 px-3 py-1.5 text-sm"
    />
  );
}
