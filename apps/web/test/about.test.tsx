import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import AboutPage from '../src/app/about/page';
import { todayInShanghai } from '../src/lib/date';

describe('AboutPage', () => {
  it('renders all 5 section headings', () => {
    render(<AboutPage />);
    for (const heading of [
      '项目介绍',
      '数据来源说明',
      '免责声明',
      '联系方式',
      '版权声明',
    ]) {
      expect(screen.getByRole('heading', { name: heading, level: 2 })).toBeTruthy();
    }
  });

  it('disclaimer contains all load-bearing phrases', () => {
    render(<AboutPage />);
    const text = document.body.textContent ?? '';
    expect(text).toContain('仅供参考');
    expect(text).toContain('不构成法律建议');
    expect(text).toContain('请以国务院公告为准');
  });

  it('data-source section names gov.cn and lunar-javascript', () => {
    render(<AboutPage />);
    const text = document.body.textContent ?? '';
    expect(text).toContain('gov.cn');
    expect(text).toContain('lunar-javascript');
  });

  it('data-source section is honest about being a snapshot, not real-time sync', () => {
    render(<AboutPage />);
    const text = document.body.textContent ?? '';
    // Must claim snapshot/non-real-time, not pretend live sync.
    expect(text.includes('非实时同步') || text.includes('快照')).toBe(true);
  });

  it('contains no raw new Date() in page source or legal.ts', () => {
    const pageSource = readFileSync(
      resolve(__dirname, '../src/app/about/page.tsx'),
      'utf8',
    );
    const legalSource = readFileSync(
      resolve(__dirname, '../src/lib/legal.ts'),
      'utf8',
    );
    expect(pageSource).not.toContain('new Date(');
    expect(legalSource).not.toContain('new Date(');
  });

  it('copyright year is derived dynamically from todayInShanghai()', () => {
    render(<AboutPage />);
    const year = Number(todayInShanghai().slice(0, 4));
    const text = document.body.textContent ?? '';
    expect(text).toContain(`© ${year} 节假日 · All rights reserved`);
    // Also assert it is NOT hardcoded to 2026 (or any other literal).
    const pageSource = readFileSync(
      resolve(__dirname, '../src/app/about/page.tsx'),
      'utf8',
    );
    expect(pageSource).not.toMatch(/©\s*2026/);
  });

  it('data-source section is honest about manual updates, not cron', () => {
    // 仓库没有 cron；必须诚实说"手动"
    render(<AboutPage />);
    const text = document.body.textContent ?? '';
    expect(text).toContain('手动定期更新');
    expect(text).toContain('非实时同步');
  });

  it('shares the disclaimer with Footer via DISCLAIMER_PARAGRAPHS', () => {
    // Refactor guard: about must import DISCLAIMER_PARAGRAPHS from lib/legal.
    const pageSource = readFileSync(
      resolve(__dirname, '../src/app/about/page.tsx'),
      'utf8',
    );
    const footerSource = readFileSync(
      resolve(__dirname, '../src/components/layout/Footer.tsx'),
      'utf8',
    );
    expect(pageSource).toContain('DISCLAIMER_PARAGRAPHS');
    expect(pageSource).toContain('@/lib/legal');
    expect(footerSource).toContain('DISCLAIMER_PARAGRAPHS');
    expect(footerSource).toContain('@/lib/legal');
  });

  it('page is a Server Component (no "use client" anywhere under app/about/)', () => {
    const pageSource = readFileSync(
      resolve(__dirname, '../src/app/about/page.tsx'),
      'utf8',
    );
    expect(pageSource).not.toMatch(/['"]use client['"]/);
  });
});