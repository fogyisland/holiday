import type { Metadata } from 'next';
import Link from 'next/link';
import { TodaySnapshot } from '@/components/home/TodaySnapshot';
import { TodayAlmanac } from '@/components/home/TodayAlmanac';
import { UpcomingHolidays } from '@/components/home/UpcomingHolidays';
import { Hero } from '@/components/commerce/Hero';
import { SectionHeading } from '@/components/commerce/SectionHeading';
import { CapabilityGrid } from '@/components/commerce/CapabilityGrid';
import { ApiShowcase } from '@/components/commerce/ApiShowcase';
import { UseCases } from '@/components/commerce/UseCases';
import { OpenSourceSection } from '@/components/commerce/OpenSourceSection';
import { Faq } from '@/components/commerce/Faq';
import { CtaBand } from '@/components/commerce/CtaBand';
import { fetchAlmanac, fetchDays, fetchToday } from '@/lib/api';
import { BRAND } from '@/lib/commerce';
import { todayInShanghai } from '@/lib/date';

/**
 * 首页 = 商务落地页 + 免费工具入口。
 *
 * 结构按「决策顺序」排：
 * 1. Hero：这是什么、给谁用；
 * 2. 今日速览：先让访客**看到东西**（真的能用的数据，不是截图）；
 * 3. 能力矩阵：有哪些能力，分别能点进去验证；
 * 4. API 展示：能直接复制的调用方式与端点清单；
 * 5. 应用场景：我的问题算不算你的问题；
 * 6. 免费开源：没有付费墙，附自部署路径；
 * 7. FAQ：打消最后的疑虑；
 * 8. CTA：唯一的转化动作。
 *
 * 首页标题刻意不套 layout 的 `template`：首页标题本身就含站名，
 * 套完会变成「… 节假日 · 节假日」。给 `title` 传字符串会自动套 template，
 * 所以这里用 `absolute` 显式覆盖。
 */
export const metadata: Metadata = {
  title: { absolute: '节假日 · 免费开源的中国节假日与万年历数据服务' },
  description:
    '中国法定节假日、调休安排与 1900–2100 年万年历的 REST API，免费开放、匿名可调；' +
    '同时提供可直接使用的万年历、黄历、星座与薪酬计算工具。',
};

/**
 * 首页依赖同进程 API 的「今日」数据。必须动态渲染：静态预渲染会把构建那一刻的
 * 今日数据（或构建时 API 未启动的空内容）固化进 HTML，跨日不会翻页。
 */
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  // 首页是落地页，取数失败时**降级**而不是整页报错：营销内容（能力矩阵、
  // API 展示、场景、开源、FAQ、CTA）与服务可用性无关，不该因为数据服务
  // 抖动就一起消失。下面会明确提示「数据暂时取不到」，而不是静悄悄地空着。
  const todayRes = await fetchToday().catch(() => null);

  const today = todayRes?.data ?? null;
  const year = today?.year ?? Number(todayInShanghai().slice(0, 4));

  const [almanacRes, daysRes] = await Promise.all([
    today ? fetchAlmanac(today.date).catch(() => null) : Promise.resolve(null),
    fetchDays(year).catch(() => null),
  ]);

  const degraded = !today;

  return (
    <>
      <Hero />

      {today && (
        <section className="mx-auto max-w-6xl px-4 py-10">
          <SectionHeading
            eyebrow="今日速览"
            title="今天是什么日子"
            description="下面这块不是截图，是接口的实时返回——和 API 返回的是同一份数据。"
          />
          <div className="grid gap-4 md:grid-cols-2">
            <TodaySnapshot
              today={today}
              weekday={today.weekday}
              nextHoliday={today.nextHoliday}
            />
            <div className="space-y-4">
              <TodayAlmanac almanac={almanacRes?.data[0] ?? null} />
              {daysRes && <UpcomingHolidays days={daysRes.data} />}
            </div>
          </div>
          <p className="mt-3 text-sm">
            <Link href="/calendar" className="text-holiday-legal underline hover:brightness-90">
              打开完整万年历 →
            </Link>
          </p>
        </section>
      )}

      {degraded && (
        <section className="mx-auto max-w-6xl px-4 pt-8">
          <p
            role="status"
            className="rounded border border-season-border bg-season-surface px-4 py-3 text-sm text-gray-700"
          >
            实时数据暂时取不到（数据服务未响应），下面的能力介绍与接口调用方式不受影响。
          </p>
        </section>
      )}

      <section className="border-t border-season-border bg-season-surface">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <SectionHeading
            eyebrow="产品能力"
            title="全套日历与工具，一个数据底座"
            description="每一块都有可直接访问的页面或接口——不需要相信我们的说法，自己打开看。"
          />
          <CapabilityGrid />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <SectionHeading
          eyebrow="开放 API"
          title="一次请求，拿到公历、农历与法定假日"
          description="统一信封、ETag 条件请求、OpenAPI 3.1 描述、分级限流，浏览器与后端都能直接调。"
        />
        <ApiShowcase />
      </section>

      <section className="border-t border-season-border bg-season-surface">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <SectionHeading
            eyebrow="应用场景"
            title="谁在用，用在哪"
            description="下面是几个典型用法，每个都标了对应的接口，你可以直接试。"
          />
          <UseCases />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <SectionHeading
          eyebrow="免费开源"
          title="不要钱，也不用注册"
          description="本站没有付费墙，也没有订阅和套餐。数据类端点匿名可调，源码完整开放，想自己跑一份也可以。"
        />
        <OpenSourceSection />
        <p className="mt-4 text-sm">
          <Link href="/open-source" className="text-holiday-legal underline hover:brightness-90">
            查看完整说明 →
          </Link>
        </p>
      </section>

      <section className="border-t border-season-border bg-season-surface">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <SectionHeading
            eyebrow="常见问题"
            title="数据可信吗，要不要花钱"
            description="关于数据来源、年份覆盖、是否收费与限流，最常被问到的几个问题。"
          />
          <Faq />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <CtaBand />
        <p className="mt-6 text-center text-xs text-gray-600">{BRAND.intro}</p>
      </section>
    </>
  );
}
