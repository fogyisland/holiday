import { notFound } from 'next/navigation';
import { HoroscopeCard } from '@/components/horoscope/HoroscopeCard';
import { ZodiacPicker } from '@/components/horoscope/ZodiacPicker';
import { fetchHoroscope } from '@/lib/api';
import { todayInShanghai } from '@/lib/date';
import { isValidZodiacSign, ZODIAC_SIGNS } from '@/lib/zodiac';

/**
 * 占位缓存：1 小时。陈旧性讨论见下方注释。
 *
 * 关于 `revalidate = 3600` 与 `generateStaticParams` 的"陈旧性"：
 *
 * 每个 [sign] 静态生成一遍，页面里"今日"取的是 `todayInShanghai()`——注意这是
 * **请求时** 调用的，而不是构建时。它在 ISR 缓存里每次刷新都会重新计算。
 * 也就是说：构建期一次性产生 12 个 HTML 壳，之后一小时内的下一次访问就会触发
 * 后台重新渲染，"今日"自然往后滚。revalidate=3600 与"按日刷"的语义吻合。
 *
 * 这点和 `/almanac/[date]` 不一样——那边 `generateStaticParams` 写了 ±7 天的窗口，
 * 是为了压住冷启动成本；星座天然只有 12 个 sign，窗口只在 revalidate 上做时间维度的
 * 轮转就够了。
 */
export const revalidate = 3600;

export function generateStaticParams(): Array<{ sign: string }> {
  return ZODIAC_SIGNS.map((z) => ({ sign: z.sign }));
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
  const res = await fetchHoroscope(today, sign).catch(() => null);
  const item = res?.data[0];
  if (!item) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="mb-4 text-3xl font-bold">星座 · {item.nameZh}</h1>
      <ZodiacPicker active={sign} />
      <div className="mt-6">
        <HoroscopeCard data={item} />
      </div>
    </div>
  );
}
