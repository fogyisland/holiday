'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { UPSTREAM_ERROR_DIGEST } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 页面级错误边界。
 *
 * 存在的意义是**别让故障长成默认英文页**。没有它的时候：
 * - 服务端未捕获异常 → Next 的默认错误页，站点 Header/Footer 与节气主题全丢，
 *   也没有「回到首页」的入口；
 * - 客户端组件渲染出错 → 同样落到默认错误页。
 *
 * ## 适用范围（实测结论，Next 15.5）
 *
 * 它能接住**客户端组件**的渲染错误。对于**服务端组件**抛出的错误，
 * Next 15.5 最终渲染的是根级 `not-found`（404「没有这一页」）——
 * 所以「数据服务挂了」这类**服务端**故障不能指望这个边界，
 * 必须在页面里显式处理：见 `components/common/UpstreamUnavailable.tsx`
 * 与 `lib/errors.ts` 的 `tryLoad()`。
 *
 * ## 为什么靠 `digest` 判断
 *
 * 生产环境里 Next **不会**把服务端错误的 `message` 传到客户端边界
 * （那是防内部细节泄露）。但 `digest` 会传。所以判断依据是
 * `error.digest`，而不是 `error.message`。
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // 留一条真实日志，方便在服务端日志里对上这次请求。
    console.error('[page-error]', error.digest ?? 'no-digest', error.message);
  }, [error]);

  const isUpstream = error.digest === UPSTREAM_ERROR_DIGEST;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <p className="text-sm font-medium text-holiday-legal">
          {isUpstream ? '服务暂时不可用' : '页面出错了'}
        </p>
        <h1 className="mt-2 text-2xl font-bold">
          {isUpstream ? '没能取到数据，服务端可能正在重启或过载' : '这一页渲染时出错了'}
        </h1>
        <p className="mt-3 text-sm text-gray-700">
          {isUpstream
            ? '这通常是临时的：数据服务没能响应。可以点下面的按钮重试，或过一会儿再来。'
            : '页面在渲染过程中遇到了意外错误。可以重试；如果反复出现，请把下面的错误码一并反馈。'}
        </p>

        {error.digest && (
          <p className="mt-3 text-xs text-gray-600">
            错误码：<code className="font-mono">{error.digest}</code>
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className={cn(
              'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            重试
          </button>
          <Link
            href="/"
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            回到首页
          </Link>
        </div>
      </div>
    </div>
  );
}
