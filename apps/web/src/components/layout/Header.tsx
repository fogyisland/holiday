import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { NAV_PRIMARY, NAV_SECONDARY } from '@/lib/commerce';
import { HeaderAccountNav } from './HeaderAccountNav';

/**
 * 站点头部。
 *
 * - 上排：品牌、主产品导航、右侧账号区（未登录：登录/注册；已登录：用户中心/后台管理）；
 * - 下排：扩展与开发者导航。
 */
export function Header() {
  return (
    <header className="border-b border-season-border bg-season-surface">
      <div className="mx-auto max-w-6xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              href="/"
              className={cn(
                'whitespace-nowrap rounded text-xl font-bold text-holiday-legal',
                FOCUS_RING,
              )}
            >
              节假日
            </Link>

            <nav
              aria-label="主导航"
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
            >
              {NAV_PRIMARY.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.hint}
                  className={cn(
                    'whitespace-nowrap rounded px-1 py-0.5 text-gray-800 transition hover:text-holiday-legal',
                    FOCUS_RING,
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <HeaderAccountNav />
        </div>

        <nav
          aria-label="扩展与开发者导航"
          className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-season-border/70 pt-2 text-xs"
        >
          {NAV_SECONDARY.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'whitespace-nowrap rounded px-1 py-0.5 text-gray-600 transition hover:text-holiday-legal',
                FOCUS_RING,
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
