import type { Metadata } from 'next';
import Link from 'next/link';
import { STATIC_YEARS } from '@/lib/years';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 这一页的标题恰好就是站名，套 layout 的 template 会渲染成「节假日 · 节假日」。
 * 用 `absolute` 输出单个「节假日」——站名照样在标题里，只是不重复两遍。
 */
export const metadata: Metadata = {
  title: { absolute: '节假日' },
  description: '中国法定节假日年历索引，按年份查看放假安排与调休。',
};

export default function HolidaysIndex() {
  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">节假日</h1>
      <div className="grid gap-4 md:grid-cols-3">
        {STATIC_YEARS.map((y) => (
          <Link
            key={y}
            href={`/holidays/${y}`}
            className={cn(
              'rounded border border-season-border bg-season-surface p-6 transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            <p className="text-2xl font-bold">{y}</p>
            <p className="text-sm text-gray-600">年历视图</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
