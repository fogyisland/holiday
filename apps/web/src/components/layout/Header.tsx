import Link from 'next/link';

const NAV = [
  { href: '/holidays', label: '节假日' },
  { href: '/almanac', label: '黄历' },
  { href: '/horoscope', label: '星座' },
  { href: '/calculator', label: '薪酬计算' },
  { href: '/about', label: '关于' },
] as const;

export function Header() {
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
        <Link href="/" className="text-xl font-bold text-holiday-legal">节假日</Link>
        <nav className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="text-gray-700 hover:text-holiday-legal">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
