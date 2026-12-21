import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { CTA_BAND } from '@/lib/commerce';

/**
 * 页面末尾的转化区块。
 *
 * 全站复用同一个组件，保证「看完内容之后该做什么」在每个页面上都是同一个动作。
 */
export function CtaBand() {
  return (
    <section className="rounded-xl border border-season-border bg-season-gradient p-8 text-center">
      <h2 className="text-2xl font-bold">{CTA_BAND.title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-gray-700">
        {CTA_BAND.description}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link
          href={CTA_BAND.primary.href}
          className={cn(
            'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          {CTA_BAND.primary.label}
        </Link>
        <Link
          href={CTA_BAND.secondary.href}
          className={cn(
            'rounded border border-season-border bg-season-surface px-5 py-2.5 text-sm font-semibold transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          {CTA_BAND.secondary.label}
        </Link>
      </div>
    </section>
  );
}
