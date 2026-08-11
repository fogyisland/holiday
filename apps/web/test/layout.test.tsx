import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Header } from '../src/components/layout/Header';
import { Footer } from '../src/components/layout/Footer';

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
  it('renders both disclaimer lines verbatim', () => {
    const { container } = render(<Footer />);
    const text = container.textContent ?? '';
    expect(text).toContain('黄历/星座内容仅供文化参考，不作为决策依据。');
    expect(text).toContain('薪酬计算遵循《劳动法》第 44 条，不构成法律意见。');
  });

  it('renders the data-source line', () => {
    const { container } = render(<Footer />);
    expect(container.textContent).toContain('© 节假日 · 数据来源：国务院公告 + 规则引擎');
  });
});
