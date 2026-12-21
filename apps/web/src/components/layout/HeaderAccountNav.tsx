'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { PublicUser } from '@holiday/shared';

/**
 * 顶栏右侧账号导航：
 * - 未登录：仅显示「登录」「注册」，不展示「后台管理」与「获取 API Key」；
 * - 已登录：显示「用户中心」，管理员额外显示「后台管理」。
 */
export function HeaderAccountNav() {
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { user?: PublicUser } } | null) => {
        if (!cancelled) setUser(body?.data?.user ?? null);
      })
      .catch(() => {
        // 离线或测试环境保持未登录态
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (user) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {user.role === 'admin' && (
          <Link
            href="/admin"
            className={cn(
              'shrink-0 whitespace-nowrap rounded border border-season-border px-3 py-1.5 text-xs font-medium text-gray-800 transition hover:border-season-accent hover:text-holiday-legal',
              FOCUS_RING,
            )}
          >
            后台管理
          </Link>
        )}
        <Link
          href="/dashboard"
          className={cn(
            'shrink-0 whitespace-nowrap rounded bg-holiday-legal px-3.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          用户中心
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/login"
        className={cn(
          'shrink-0 whitespace-nowrap rounded border border-holiday-legal px-3 py-1.5 text-xs font-medium text-holiday-legal transition hover:bg-holiday-legal/10',
          FOCUS_RING,
        )}
      >
        登录
      </Link>
      <Link
        href="/register"
        className={cn(
          'shrink-0 whitespace-nowrap rounded bg-holiday-legal px-3.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-90',
          FOCUS_RING,
        )}
      >
        注册
      </Link>
    </div>
  );
}
