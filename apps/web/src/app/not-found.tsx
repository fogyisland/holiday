import type { Metadata } from 'next';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 404 页面。
 *
 * 没有它时，Next 会渲染默认的英文 "404 / This page could not be found."——
 * 对一个全中文站点是明显的体验断层，而且默认页里没有任何站内链接，
 * 用户只能自己敲地址栏回去。
 *
 * 这里补上三件事：说清楚发生了什么、给出去处（首页 / 万年历 / 节假日）、
 * 以及把可访问性做对（`<h1>` 是页面唯一主标题）。
 */
export const metadata: Metadata = {
  title: '页面不存在',
  description: '你访问的页面不存在或已被移除。',
};

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <p className="text-sm font-medium text-holiday-legal">404</p>
        <h1 className="mt-2 text-2xl font-bold">没有这一页</h1>
        <p className="mt-3 text-sm text-gray-700">
          你访问的地址不存在，或者已经被移走了。可以从下面几个入口重新开始。
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/"
            className={cn(
              'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            回到首页
          </Link>
          <Link
            href="/calendar"
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            万年历
          </Link>
          <Link
            href="/holidays"
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            法定节假日
          </Link>
        </div>
      </div>
    </div>
  );
}
