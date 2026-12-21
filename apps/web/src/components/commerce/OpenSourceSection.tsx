import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { OPEN_SOURCE } from '@/lib/commerce';

/**
 * 首页的「开源与免费」区块。
 *
 * 这一段替代了商业站常见的「定价预览」——本站没有套餐，
 * 所以要讲清楚的是**两件事**：不花钱，以及你自己也能跑一份。
 */
export function OpenSourceSection() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <div className="rounded-lg border border-season-border bg-season-surface p-6">
          <h3 className="text-lg font-bold">{OPEN_SOURCE.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-gray-700">{OPEN_SOURCE.summary}</p>
          <ul className="mt-4 space-y-2 text-sm text-gray-700">
            {OPEN_SOURCE.points.map((point) => (
              <li key={point.title} className="flex gap-2">
                <span className="text-holiday-yi">·</span>
                <span>
                  <strong className="text-gray-900">{point.title}</strong>：{point.description}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-gray-600">{OPEN_SOURCE.licenseNote}</p>
        </div>
      </div>

      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <h3 className="mb-4 text-lg font-bold">{OPEN_SOURCE.selfHostTitle}</h3>
        <ol className="space-y-4">
          {OPEN_SOURCE.selfHostSteps.map((step) => (
            <li key={step.title}>
              <p className="text-sm font-semibold">{step.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">{step.description}</p>
            </li>
          ))}
        </ol>
        <Link
          href="/open-source"
          className={cn(
            'mt-5 inline-block rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          看完整的自部署说明 →
        </Link>
      </div>
    </div>
  );
}
