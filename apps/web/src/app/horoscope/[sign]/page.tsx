import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HoroscopeCard } from '@/components/horoscope/HoroscopeCard';
import { ZodiacPicker } from '@/components/horoscope/ZodiacPicker';
import { fetchHoroscope } from '@/lib/api';
import { tryLoad } from '@/lib/errors';
import { UpstreamUnavailable } from '@/components/common/UpstreamUnavailable';
import { todayInShanghai } from '@/lib/date';
import { isValidZodiacSign, ZODIAC_SIGNS } from '@/lib/zodiac';

/**
 * 关于 `revalidate` 与 `generateStaticParams` 的"陈旧性"：
 *
 * 每个 [sign] 静态生成一遍，页面里"今日"取的是 `todayInShanghai()`——注意这是
 * **请求时** 调用的，而不是构建时。它在 ISR 缓存里每次刷新都会重新计算。
 * 也就是说：构建期一次性产生 12 个 HTML 壳，之后过了 revalidate 窗口的下一次访问
 * 就会触发后台重新渲染，"今日"自然往后滚。
 *
 * 这个值从 3600 降到 `REVALIDATE.VOLATILE`（300）：原来的一小时窗口意味着
 * 北京时间跨日之后，最长有一小时会把**昨天**的运势顶着"今日"两个字发出去。
 * 那不是陈旧，那是错的。300 秒把窗口压到 5 分钟。
 *
 * 与 `lib/api.ts` 保持同一个常量，是因为 Next.js 会取整条路由里最小的 revalidate；
 * 页面这里若还写 3600，实际生效的仍是 fetch 的 300，那个 3600 就成了误导性的注释。
 *
 * 这点和 `/almanac/[date]` 一样：两者都依赖同进程 API 取数，均走动态渲染，
 * 构建期不请求 API。
 */
/**
 * 依赖同进程 API 的今日运势：动态渲染（不预渲染），构建期不请求 API，
 * 跨日也不会把昨天的页面固化在静态缓存里。
 */
export const dynamic = 'force-dynamic';

/**
 * 标题里的中文星座名从 `ZODIAC_SIGNS` 查表，而不是等 API 回包里的 `nameZh`——
 * metadata 不该为了一个标题再打一次网络请求，而且 API 挂掉时标题也不该跟着塌成兜底值。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ sign: string }>;
}): Promise<Metadata> {
  const { sign } = await params;
  const zodiac = ZODIAC_SIGNS.find((z) => z.sign === sign);
  if (!zodiac) {
    return { title: '星座' };
  }
  return {
    title: `${zodiac.nameZh}座 · 今日运势`,
    description: `${zodiac.nameZh}座今日运势：综合、爱情、事业、财运与健康评分，内容仅供文化参考。`,
  };
}

export default async function SignPage({
  params,
}: {
  params: Promise<{ sign: string }>;
}) {
  const { sign } = await params;
  if (!isValidZodiacSign(sign)) {
    notFound();
  }

  const today = todayInShanghai();
  // 取数失败分两种：上游挂了 → 渲染降级面板；确实没有这一天的运势 → 404。
  const res = await tryLoad(fetchHoroscope(today, sign));
  if (!res) {
    return (
      <div className="mx-auto max-w-4xl p-4 py-8">
        <UpstreamUnavailable />
      </div>
    );
  }
  const item = res.data[0];
  if (!item) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl p-4 py-8">
      <h1 className="mb-4 text-3xl font-bold">星座 · {item.nameZh}</h1>
      <ZodiacPicker active={sign} />
      <div className="mt-6">
        <HoroscopeCard data={item} />
      </div>
    </div>
  );
}
