'use client';

import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Footer } from './Footer';

/**
 * 前台站点外壳：
 * - 普通页面渲染公共 Header / Footer；
 * - 管理后台（/admin 及其子路由）使用独立的 AdminLayout，不渲染前台导航与页脚；
 * - 初始化向导（/init）同样使用独立界面，避免干扰首次部署流程。
 */
export function isStandalonePath(pathname: string | null | undefined): boolean {
  return (
    pathname === '/admin' ||
    Boolean(pathname?.startsWith('/admin/')) ||
    pathname === '/init'
  );
}

/** 兼容旧命名：管理后台路径判定。 */
export function isAdminPath(pathname: string | null | undefined): boolean {
  return pathname === '/admin' || Boolean(pathname?.startsWith('/admin/'));
}

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (isStandalonePath(pathname)) {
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
