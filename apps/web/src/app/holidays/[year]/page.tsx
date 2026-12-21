import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { YearCalendar } from '@/components/calendar/YearCalendar';
import { fetchDays } from '@/lib/api';
import { tryLoad } from '@/lib/errors';
import { UpstreamUnavailable } from '@/components/common/UpstreamUnavailable';
import { isSupportedYear } from '@/lib/years';

/**
 * 页面依赖同进程 API 取当年日数据。动态渲染：构建期不请求 API（干净检出
 * 无需先起服务即可 `next build`），请求时再从同进程 Fastify 取实时数据。
 */
export const dynamic = 'force-dynamic';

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

export default async function YearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const yearNum = Number(year);
  if (!/^\d{4}$/.test(year) || !isSupportedYear(yearNum)) {
    notFound();
  }

  // 取数失败分两种：上游挂了 → 渲染降级面板；上游说了「这一年没数据」→ 404。
  const res = await tryLoad(fetchDays(yearNum));
  if (!res) {
    return (
      <div className="mx-auto max-w-6xl p-4 py-8">
        <UpstreamUnavailable />
      </div>
    );
  }
  if (res.data.length === 0) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">{year} 年日历</h1>
      <YearCalendar year={yearNum} days={res.data} />
    </div>
  );
}
