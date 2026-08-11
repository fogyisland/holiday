import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { Header } from '../src/components/layout/Header';
import { Footer } from '../src/components/layout/Footer';
import { todayInShanghai } from '../src/lib/date';

const EXPECTED_NAV = [
  { href: '/holidays', label: '节假日' },
  { href: '/almanac', label: '黄历' },
  { href: '/horoscope', label: '星座' },
  { href: '/calculator', label: '薪酬计算' },
  { href: '/about', label: '关于' },
] as const;

describe('Header', () => {
  it('renders 5 nav links with correct hrefs', () => {
    const { container } = render(<Header />);
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(EXPECTED_NAV.length + 1); // 5 nav + 1 logo
    for (const expected of EXPECTED_NAV) {
      const link = container.querySelector(`a[href="${expected.href}"]`);
      expect(link).not.toBeNull();
      expect(link?.textContent).toBe(expected.label);
    }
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
    expect(text).toContain(`© ${year} 节假日 · All rights reserved`);
    expect(text).toContain('数据来源：国务院公告 + lunar-javascript + 自研规则引擎');
  });

  it('does not assert a license that the repo has not chosen', () => {
    const { container } = render(<Footer />);
    const text = container.textContent ?? '';
    expect(text).not.toContain('MIT License');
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