'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { PublicUser } from '@holiday/shared';

/**
 * 轻量登录引导条：
 * - 未登录时提示「登录后可保存查询记录，并申请 MCP / API Token」，提供直达登录与注册按钮；
 * - 已登录时显示当前账号与「用户中心」入口。
 */
export function LoginPromptBanner({ feature = '保存查询记录' }: { feature?: string }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { user?: PublicUser } } | null) => {
        if (!cancelled) setUser(body?.data?.user ?? null);
      })
      .catch(() => {
        // 离线或测试环境静默降级为未登录态
      })
      .finally(() => {
        if (!cancelled) setChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (checked && user) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-season-border bg-season-surface px-4 py-2 text-xs text-gray-700">
        <span>
          当前已登录：<strong className="text-gray-900">{user.username}</strong>
        </span>
        <Link
          href="/dashboard"
          className={cn('rounded font-medium text-holiday-legal underline', FOCUS_RING)}
        >
          前往用户中心 →
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-holiday-legal/25 bg-season-surface px-4 py-3 text-sm">
      <p className="text-gray-700">
        <strong className="text-gray-900">登录后可{feature}</strong>
        ，并支持在线申请 MCP 与 API Token。
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/login"
          className={cn(
            'rounded bg-holiday-legal px-3.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          立即登录
        </Link>
        <Link
          href="/register"
          className={cn(
            'rounded border border-season-border px-3 py-1.5 text-xs font-medium text-gray-800 transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          注册
        </Link>
      </div>
    </div>
  );
}
