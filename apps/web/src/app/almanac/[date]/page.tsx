import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Laohuangli } from '@/components/almanac/Laohuangli';
import { LaohuangliNav } from '@/components/almanac/LaohuangliNav';
import { LaohuangliMonthStrip } from '@/components/almanac/LaohuangliMonthStrip';
import { fetchCalendar, fetchCalendarDay } from '@/lib/api';
import { tryLoad } from '@/lib/errors';
import { UpstreamUnavailable } from '@/components/common/UpstreamUnavailable';
import { todayInShanghai } from '@/lib/date';

/** ISO 日历日：YYYY-MM-DD。先做正则形状检查再用 Date 校验真实日历日。 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  // 用 UTC 构造后再做 round-trip：2026-02-30 会变成 2026-03-02，round-trip 不等即非法。
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

/**
 * 老黄历页面。
 *
 * 内容由 URL 里的确定日期决定，但取数依赖同进程 API；动态渲染（不预渲染），
 * 避免构建期没有 API 时把页面固化 404、也避免为日期窗口发一堆构建期请求。
 * 页面级缓存交给上游 fetch 的 revalidate。
 */
export const dynamic = 'force-dynamic';

/**
 * 标题依赖 `[date]` 参数，只能走 `generateMetadata`。
 * 非法日期不在这里拦——页面组件会 `notFound()`，
 * 但标题仍要避免把任意用户输入原样回显，所以先过一遍 `isValidIsoDate`。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ date: string }>;
}): Promise<Metadata> {
  const { date } = await params;
  if (!isValidIsoDate(date)) {
    return { title: '黄历' };
  }
  return {
    title: `${date} 老黄历`,
    description:
      `${date} 老黄历：公历与农历对照、宜忌、冲煞、吉神方位、值神、星宿、纳音与彭祖百忌，` +
      '附当月日历总表。',
  };
}

export default async function AlmanacDatePage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!isValidIsoDate(date)) {
    notFound();
  }

  // 主数据取不到就渲染降级面板；确实没有这一天的数据才 404。
  const detailRes = await tryLoad(fetchCalendarDay(date));
  if (!detailRes) {
    return (
      <div className="mx-auto max-w-4xl p-4 py-8">
        <UpstreamUnavailable />
      </div>
    );
  }

  // 当月日历条是**补充信息**，取不到时黄历主体照常渲染。
  const monthRes = await fetchCalendar(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)),
  ).catch(() => null);

  const { day, almanac } = detailRes.data;
  const today = todayInShanghai();

  return (
    <div className="mx-auto max-w-4xl p-4 py-8">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">老黄历</h1>
        <p className="mt-1 text-sm text-gray-700">
          每日宜忌、冲煞、吉神方位、值神星宿与彭祖百忌。查日子、做忌讳、看老黄历，都在这一页。
        </p>
      </div>

      <div className="mb-4">
        <LaohuangliNav date={date} today={today} />
      </div>

      <Laohuangli day={day} almanac={almanac} />

      {monthRes && monthRes.data.days.length > 0 && (
        <LaohuangliMonthStrip
          year={Number(date.slice(0, 4))}
          month={Number(date.slice(5, 7))}
          days={monthRes.data.days}
          currentDate={date}
        />
      )}

      <p className="mt-6 text-xs leading-relaxed text-gray-600">
        本页内容仅供文化参考与日常查阅，不作为任何决策依据。
        涉及婚嫁、动土、开业等重要事项，请以当地习俗与专业人士意见为准。
      </p>
    </div>
  );
}
