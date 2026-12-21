import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { CAPABILITIES } from '@/lib/commerce';

/**
 * 产品能力矩阵。
 *
 * 每张卡片都带一个**能点进去**的链接——商务页上的能力描述如果点不到，
 * 访客就只能「相信」而不是「验证」。卡片里的三个要点是给技术决策者看的
 * 差异点，不是营销话术。
 */
export function CapabilityGrid() {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {CAPABILITIES.map((capability) => (
        <article
          key={capability.id}
          className="flex flex-col rounded-lg border border-season-border bg-season-surface p-5"
        >
          <h3 className="text-lg font-bold">{capability.title}</h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-gray-700">
            {capability.description}
          </p>
          <ul className="mt-3 space-y-1 text-sm text-gray-700">
            {capability.points.map((point) => (
              <li key={point} className="flex gap-2">
                <span className="text-holiday-yi">·</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <Link
            href={capability.href}
            className={cn(
              'mt-4 inline-block self-start rounded border border-season-border px-3 py-1.5 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            {capability.linkLabel} →
          </Link>
        </article>
      ))}
    </div>
  );
}
