import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

const NAV = [
  { href: '/holidays', label: '节假日' },
  { href: '/almanac', label: '黄历' },
  { href: '/horoscope', label: '星座' },
  { href: '/calculator', label: '薪酬计算' },
  { href: '/about', label: '关于' },
] as const;

export function Header() {
  return (
    <header className="border-b border-season-border bg-season-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
        <Link href="/" className={cn('rounded text-xl font-bold text-holiday-legal', FOCUS_RING)}>节假日</Link>
        <nav className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn('rounded text-gray-700 hover:text-holiday-legal', FOCUS_RING)}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
