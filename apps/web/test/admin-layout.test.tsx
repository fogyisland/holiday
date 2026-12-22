import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { isAdminPath } from '../src/components/layout/AppChrome';
import AdminLayout from '../src/app/admin/layout';

/**
 * 管理后台使用独立界面：
 * - 根布局通过 AppChrome 在 /admin 下隐藏前台 Header / Footer；
 * - /admin 自带 AdminLayout 顶栏与内容容器，不跟随前台节气配色。
 */
describe('isAdminPath', () => {
  it('matches /admin and its sub-routes only', () => {
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/admin/')).toBe(true);
    expect(isAdminPath('/admin/users')).toBe(true);
    expect(isAdminPath('/')).toBe(false);
    expect(isAdminPath('/administrator')).toBe(false);
    expect(isAdminPath(null)).toBe(false);
  });
});

describe('AdminLayout 独立后台壳', () => {
  it('renders its own top bar, main container and back-to-site link', () => {
    const { container } = render(
      <AdminLayout>
        <p>后台内容</p>
      </AdminLayout>,
    );
    const shell = container.querySelector('[data-admin-shell="true"]') as HTMLElement | null;
    expect(shell).not.toBeNull();
    expect(shell?.className).toContain('bg-season-bg');
    expect(container.querySelector('header')?.textContent).toContain('节假日 · 管理后台');
    expect(container.querySelector('main')?.textContent).toContain('后台内容');
    expect(container.querySelector('a[href="/"]')?.textContent).toBe('返回前台');
    // 独立后台不渲染前台页脚
    expect(container.querySelector('footer')).toBeNull();
  });

  it('uses fixed neutral admin colors instead of the seasonal site palette', () => {
    const { container } = render(
      <AdminLayout>
        <span>x</span>
      </AdminLayout>,
    );
    const shell = container.querySelector('[data-admin-shell="true"]') as HTMLElement;
    expect(shell.style.getPropertyValue('--season-bg')).toBe('241 245 249');
    expect(shell.style.getPropertyValue('--season-accent')).toBe('37 99 235');
  });

  it('root layout routes admin pages through AppChrome and not public Header/Footer directly', () => {
    const layoutSource = readFileSync(resolve(__dirname, '../src/app/layout.tsx'), 'utf8');
    expect(layoutSource).toContain('<AppChrome>');
    expect(layoutSource).not.toContain('<Header />');
    expect(layoutSource).not.toContain('<Footer />');
  });
});
