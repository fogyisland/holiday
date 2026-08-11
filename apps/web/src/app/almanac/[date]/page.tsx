import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AlmanacPanel } from '@/components/almanac/AlmanacPanel';
import { DatePicker } from '@/components/ui/DatePicker';
import { fetchAlmanac } from '@/lib/api';
import { todayInShanghai, addDays } from '@/lib/date';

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
 * 一天过期后重新校验——黄历可按日缓存，但不可在构建期预渲染全部日期，
 * 否则会发出 ~730 次 API 请求、且窗口会无声地陈旧。改用 ISR：默认按需渲染，
 * 缓存由 `revalidate` 控制。仅预渲染极小的窗口（今天前后 ±7 天），
 * 覆盖最常见的"翻日历"操作，同时把冷启动成本压到最低。
 */
export const revalidate = 86400;

export function generateStaticParams(): Array<{ date: string }> {
  const today = todayInShanghai();
  const out: Array<{ date: string }> = [];
  for (let offset = -7; offset <= 7; offset++) {
    out.push({ date: addDays(today, offset) });
  }
  return out;
}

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
    title: `${date} 黄历`,
    description: `${date} 的黄历宜忌、冲煞、五行与吉神方位，内容仅供文化参考。`,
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

  const res = await fetchAlmanac(date).catch(() => null);
  const almanac = res?.data[0];
  if (!almanac) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">黄历</h1>
        <DatePicker value={date} basePath="/almanac" />
      </div>
      <AlmanacPanel almanac={almanac} />
    </div>
  );
}
