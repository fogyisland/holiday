import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { Header } from '../src/components/layout/Header';
import { Footer } from '../src/components/layout/Footer';
import { todayInShanghai } from '../src/lib/date';
import { NAV_PRIMARY, NAV_SECONDARY } from '../src/lib/commerce';

/**
 * 导航项不再写死在这个测试里，而是从 `lib/commerce.ts` 取——
 * 导航是**内容**，它的真相源在文案层，测试照抄一份必然会漂移。
 * 这里断言的是「导航项确实渲染出来了」，而不是「导航项恰好是这几个」。
 */
const EXPECTED_NAV = [
  ...NAV_PRIMARY.map((item) => ({ href: item.href, label: item.label })),
  ...NAV_SECONDARY.map((item) => ({ href: item.href, label: item.label })),
];

describe('Header', () => {
  it('renders every nav link with the correct href and label', () => {
    const { container } = render(<Header />);
    for (const expected of EXPECTED_NAV) {
      const link = container.querySelector(`a[href="${expected.href}"]`);
      expect(link).not.toBeNull();
      expect(link?.textContent).toBe(expected.label);
    }
  });

  it('renders login and register links when logged out and hides admin/api-key', () => {
    const { container } = render(<Header />);
    expect(container.querySelector('a[href="/login"]')?.textContent).toBe('登录');
    expect(container.querySelector('a[href="/register"]')?.textContent).toBe('注册');
    expect(container.querySelector('a[href="/admin"]')).toBeNull();
    expect(container.querySelector('a[href="/contact"]')).toBeNull();
  });

  it('renders the logo linking to home', () => {
    const { container } = render(<Header />);
    const logo = container.querySelector('a[href="/"]');
    expect(logo).not.toBeNull();
    expect(logo?.textContent).toBe('节假日');
  });

  it('uses the holiday palette for the brand color', () => {
    const { container } = render(<Header />);
    const logo = container.querySelector('a[href="/"]') as HTMLElement;
    expect(logo.className).toContain('text-holiday-legal');
  });
});

describe('Footer', () => {
  it('renders the first two DISCLAIMER_PARAGRAPHS verbatim (Task 19 byte-identical)', () => {
    const { container } = render(<Footer />);
    const text = container.textContent ?? '';
    expect(text).toContain('黄历/星座内容仅供文化参考，不作为决策依据。');
    expect(text).toContain('薪酬计算遵循《劳动法》第 44 条，不构成法律意见。');
  });

  it('renders the data-source line with year and attribution', () => {
    const { container } = render(<Footer />);
    const year = Number(todayInShanghai().slice(0, 4));
    const text = container.textContent ?? '';
    expect(text).toContain(`© ${year} 节假日 · MIT License`);
    expect(text).toContain('数据来源：国务院公告 + lunar-javascript + 自研规则引擎');
  });

  it('asserts the license the repo has actually chosen', () => {
    // 仓库根目录有 LICENSE（MIT），因此版权行可以明确写出许可名称。
    // 在选定许可之前，这里断言的是「不出现任何许可名」。
    const { container } = render(<Footer />);
    const text = container.textContent ?? '';
    expect(text).toContain('MIT License');
  });

  it('shares the disclaimer with /about via DISCLAIMER_PARAGRAPHS', () => {
    // Refactor guard: Footer must import DISCLAIMER_PARAGRAPHS from lib/legal.
    const footerSource = readFileSync(
      resolve(__dirname, '../src/components/layout/Footer.tsx'),
      'utf8',
    );
    expect(footerSource).toContain('DISCLAIMER_PARAGRAPHS');
    expect(footerSource).toContain('@/lib/legal');
  });
});