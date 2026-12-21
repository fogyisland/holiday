'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 「上游数据服务暂时不可用」面板。
 *
 * 为什么要有它，而不是让页面抛出去交给 Next 的错误边界：
 *
 * 1. **框架边界不可靠**。实测 Next 15.5 下，服务端组件抛出的错误最终渲染的是
 *    根级 `not-found`（404「没有这一页」）——那在事实上是**错的**：
 *    用户访问的是一个真实存在的页面，只是数据服务当时没响应。
 *    把它说成「没有这一页」，用户会去查 URL，运维会去查路由，都查错了方向。
 * 2. **状态码语义**。上游故障时页面本身是好的（导航、外壳、说明都在），
 *    缺的只是数据。直接渲染降级面板，页面结构完整、主题不塌、导航可继续用。
 *
 * 数据取不到时**必须**显式告诉用户，不能静悄悄地渲染成空列表——
 * 「空列表」和「服务挂了」在用户眼里是两种完全不同的东西。
 */
export function UpstreamUnavailable({
  title = '数据服务暂时不可用',
  description = '这一页需要实时向数据服务取数，但它现在没有响应。通常是临时的（服务重启、过载或网络抖动），稍后重试即可。',
  className,
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'rounded-lg border border-season-border bg-season-surface p-6',
        className,
      )}
    >
      <p className="text-sm font-medium text-holiday-legal">503 · 服务暂时不可用</p>
      <h1 className="mt-2 text-2xl font-bold">{title}</h1>
      <p className="mt-3 text-sm text-gray-700">{description}</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href=""
          className={cn(
            'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          重新加载
        </a>
        <Link
          href="/"
          className={cn(
            'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          回到首页
        </Link>
        <Link
          href="/api-docs"
          className={cn(
            'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          直接调 API
        </Link>
      </div>

      <p className="mt-4 text-xs text-gray-600">
        如果你是在调用 API 而不是浏览网页：错误码 503 表示上游未响应，可按 Retry-After 重试。
      </p>
    </div>
  );
}
