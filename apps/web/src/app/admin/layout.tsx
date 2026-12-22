import type { Metadata } from 'next';
import Link from 'next/link';
import { FOCUS_RING } from '@/lib/a11y';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: '管理后台',
  description: '节假日站点独立管理后台：用户、Token、数据抓取与系统设置。',
  robots: { index: false, follow: false },
};

/**
 * 管理端独立配色：不跟随前台 24 节气换肤，固定为中性灰蓝，和前台站点明确区分。
 * 变量格式与 `globals.css` 的 `--season-*` 一致（R G B），供 Tailwind 的颜色 token 使用。
 */
const ADMIN_THEME_STYLE = {
  '--season-bg': '241 245 249',
  '--season-surface': '255 255 255',
  '--season-border': '226 232 240',
  '--season-accent': '37 99 235',
  '--season-text': '15 23 42',
  '--season-gradient-from': '#f8fafc',
  '--season-gradient-to': '#e2e8f0',
} as React.CSSProperties;

/**
 * 独立后台壳：不渲染前台 Header / Footer，自带管理端顶栏与内容容器。
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex min-h-screen flex-1 flex-col bg-season-bg text-season-text"
      style={ADMIN_THEME_STYLE}
      data-admin-shell="true"
    >
      <header className="sticky top-0 z-30 border-b border-season-border bg-season-surface">
        <div className="mx-auto flex w-full max-w-[90rem] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-holiday-legal text-sm font-bold text-white"
            >
              假
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-5 text-season-text">节假日 · 管理后台</p>
              <p className="truncate text-xs leading-4 text-gray-600">Admin Console</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-full border border-season-border px-2.5 py-1 text-[11px] font-medium text-gray-600 sm:inline">
              独立管理端
            </span>
            <Link
              href="/"
              className={cn(
                'whitespace-nowrap rounded-md border border-season-border bg-season-surface px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:border-season-accent hover:text-season-accent',
                FOCUS_RING,
              )}
            >
              返回前台
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
