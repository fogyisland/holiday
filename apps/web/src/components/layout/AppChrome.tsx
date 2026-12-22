'use client';

import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Footer } from './Footer';

/**
 * 前台站点外壳：
 * - 普通页面渲染公共 Header / Footer；
 * - 管理后台（/admin 及其子路由）使用独立的 AdminLayout，不渲染前台导航与页脚。
 */
export function isAdminPath(pathname: string | null | undefined): boolean {
  return pathname === '/admin' || Boolean(pathname?.startsWith('/admin/'));
}

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = isAdminPath(pathname);

  if (isAdminRoute) {
    return <div className="flex min-h-screen flex-1 flex-col">{children}</div>;
  }

  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
