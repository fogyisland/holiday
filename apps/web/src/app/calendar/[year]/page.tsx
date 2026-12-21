import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarYearGrid } from '@/components/calendar/perpetual/CalendarYearGrid';
import { fetchCalendar } from '@/lib/api';
import { tryLoad } from '@/lib/errors';
import { UpstreamUnavailable } from '@/components/common/UpstreamUnavailable';
import { isSupportedCalendarYear, monthPath } from '@/lib/calendar';
import { todayInShanghai } from '@/lib/date';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 万年历年度总览。
 *
 * 12 个月并排，一屏看完一整年的法定假日分布。
 * 调月看细节走 `/calendar/[year]/[month]`。
 */
export const revalidate = 86400;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ year: string }>;
}): Promise<Metadata> {
  const { year } = await params;
  if (!/^\d{4}$/.test(year) || !isSupportedCalendarYear(Number(year))) {
    return { title: '万年历' };
  }
  return {
    title: `${year} 年万年历`,
    description: `${year} 年整年万年历：农历、干支、生肖、节气与法定节假日一屏总览，支持 1900–2100 年。`,
  };
}

export default async function CalendarYearPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  if (!/^\d{4}$/.test(year)) {
    notFound();
  }
  const yearNum = Number(year);
  if (!isSupportedCalendarYear(yearNum)) {
    notFound();
  }

  // 取数失败分两种：上游挂了 → 渲染降级面板；上游说了「这段时间没数据」→ 404。
  // 绝不能把两者都变成 404——那是把「服务挂了」伪装成「没有这一页」。
  const res = await tryLoad(fetchCalendar(yearNum));
  if (!res) {
    return (
      <div className="mx-auto max-w-6xl p-4 py-8">
        <UpstreamUnavailable />
      </div>
    );
  }
  if (res.data.days.length === 0) {
    notFound();
  }

  const today = todayInShanghai();
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));

  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="mb-1 text-2xl font-bold">{yearNum} 年万年历</h1>
          <p className="text-sm text-gray-700">
            一屏看完 {yearNum} 年的法定节假日分布；点任意月份查看农历、节气与宜忌详情。
          </p>
        </div>
        <Link
          href={monthPath(todayYear, todayMonth)}
          className={cn(
            'rounded border border-season-border px-3 py-1 text-sm transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          回到今天
        </Link>
      </div>

      <CalendarYearGrid year={yearNum} days={res.data.days} />
    </div>
  );
}
