import { notFound } from 'next/navigation';
import { YearCalendar } from '@/components/calendar/YearCalendar';
import { fetchDays } from '@/lib/api';
import { STATIC_YEARS } from '@/lib/years';

export const revalidate = 86400;

export function generateStaticParams(): Array<{ year: string }> {
  return STATIC_YEARS.map((y) => ({ year: String(y) }));
}

export default async function YearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const yearNum = Number(year);
  if (!/^\d{4}$/.test(year) || !Number.isFinite(yearNum) || !STATIC_YEARS.includes(yearNum)) {
    notFound();
  }

  const res = await fetchDays(yearNum).catch(() => null);
  if (!res) {
    return (
      <div className="mx-auto max-w-6xl p-4">
        <h1 className="mb-6 text-3xl font-bold">{year} 年日历</h1>
        <p>暂无数据</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-4">
      <h1 className="mb-6 text-3xl font-bold">{year} 年日历</h1>
      <YearCalendar year={yearNum} days={res.data} />
    </div>
  );
}
