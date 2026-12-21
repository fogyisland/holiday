import type { Metadata } from 'next';
import Link from 'next/link';
import { currentYear, holidayYears } from '@/lib/years';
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

/**
 * 页面里的年份是「去年 / 今年 / 明年」，会随年份滚动，所以**不能**只在构建那一刻算一次：
 * 否则 2028 年打开，索引页上仍然是 2026、2027，用户找不到 2028。
 *
 * 这里保持静态生成（索引页要被搜索引擎直接抓取），但每天重新生成一次——
 * 既保住了静态页的响应速度，又不会把年份钉死在构建当天。
 */
export const revalidate = 86400;

export default function HolidaysIndex() {
  // 年份在**渲染那一刻**现算，不用模块级常量——常量在进程启动时就冻结了。
  const nowYear = currentYear();
  const years = holidayYears(nowYear);

  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">节假日</h1>
      <div className="grid gap-4 md:grid-cols-3">
        {years.map((y) => (
          <Link
            key={y}
            href={`/holidays/${y}`}
            className={cn(
              'rounded border border-season-border bg-season-surface p-6 transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            <p className="text-2xl font-bold">{y}</p>
            <p className="text-sm text-gray-600">{relativeYearLabel(y, nowYear)}年历视图</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * 给年份配一个相对称呼，让用户一眼知道该点哪个。
 * 落在「去年 / 今年 / 明年」之外时退回中性文案，不硬套标签。
 */
function relativeYearLabel(year: number, nowYear: number): string {
  if (year === nowYear) return '今年';
  if (year === nowYear - 1) return '去年';
  if (year === nowYear + 1) return '明年';
  return '';
}
