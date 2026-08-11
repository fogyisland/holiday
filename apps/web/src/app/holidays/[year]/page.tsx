import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { YearCalendar } from '@/components/calendar/YearCalendar';
import { fetchDays } from '@/lib/api';
import { STATIC_YEARS, isSupportedYear } from '@/lib/years';

export const revalidate = 86400;

/**
 * 标题依赖 `[year]` 参数，只能走 `generateMetadata`，静态 `metadata` 拿不到 params。
 * 这里不重复校验年份合法性——非法年份在页面组件里 `notFound()`，
 * 404 的 metadata 由 Next.js 接管。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ year: string }>;
}): Promise<Metadata> {
  const { year } = await params;
  return {
    title: `${year} 年节假日`,
    description: `${year} 年中国法定节假日放假安排与调休日历。`,
  };
}

export function generateStaticParams(): Array<{ year: string }> {
  return STATIC_YEARS.map((y) => ({ year: String(y) }));
}

export default async function YearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const yearNum = Number(year);
  if (!/^\d{4}$/.test(year) || !isSupportedYear(yearNum)) {
    notFound();
  }

  const res = await fetchDays(yearNum);
  if (res.data.length === 0) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-6xl p-4">
      <h1 className="mb-6 text-3xl font-bold">{year} 年日历</h1>
      <YearCalendar year={yearNum} days={res.data} />
    </div>
  );
}
