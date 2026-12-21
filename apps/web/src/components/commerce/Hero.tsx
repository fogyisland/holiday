import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { HERO, HERO_STATS, BRAND } from '@/lib/commerce';

/**
 * 首页 Hero。
 *
 * 两个层次的诉求必须同时在场：
 * - **访客**（HR、行政、个人）要马上能用的东西 → 次要按钮指向免费工具；
 * - **采购决策者**要能判断「这东西能不能接进我的系统」→ 主按钮指向 API 文档。
 *
 * 因此主按钮不是「联系我们」而是「查看 API 文档」——先让人看见能力，
 * 转化动作放在页面末尾的 CTA 区。
 */
export function Hero() {
  return (
    <section className="border-b border-season-border bg-season-gradient">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
        <p className="mb-3 inline-block rounded-full border border-season-border bg-season-surface px-3 py-1 text-xs font-semibold text-holiday-legal">
          {HERO.eyebrow}
        </p>
        <h1 className="max-w-3xl text-3xl font-bold leading-tight sm:text-5xl">{HERO.title}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-gray-700 sm:text-lg">
          {HERO.subtitle}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={HERO.primaryCta.href}
            className={cn(
              'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            {HERO.primaryCta.label}
          </Link>
          <Link
            href={HERO.secondaryCta.href}
            className={cn(
              'rounded border border-season-border bg-season-surface px-5 py-2.5 text-sm font-semibold transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            {HERO.secondaryCta.label}
          </Link>
        </div>

        <p className="mt-4 text-xs text-gray-600">
          {BRAND.name} · {BRAND.tagline} · 公开端点匿名可调，无需注册
        </p>

        <dl className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {HERO_STATS.map((stat) => (
            <div key={stat.label} className="rounded-lg border border-season-border bg-season-surface p-4">
              <dt className="text-xs text-gray-600">{stat.label}</dt>
              <dd className="mt-1 font-mono text-2xl font-bold text-season-accent">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
