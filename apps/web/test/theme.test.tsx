import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { render } from '@testing-library/react';
import RootLayout from '../src/app/layout';
import { Card } from '../src/components/ui/Card';
import { Header } from '../src/components/layout/Header';
import { Footer } from '../src/components/layout/Footer';
import { Button } from '../src/components/ui/Button';
import { getSolarTerm } from '../src/lib/solarTerms';
import { todayInShanghai } from '../src/lib/date';

const SRC = resolve(__dirname, '../src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.tsx$/.test(full)) out.push(full);
  }
  return out;
}

const TSX_FILES = walk(SRC);

describe('源码扫描前置条件', () => {
  it('扫到了足够多的 tsx 文件（防止下面的守卫测试空跑通过）', () => {
    expect(TSX_FILES.length).toBeGreaterThan(20);
  });
});

/**
 * RootLayout 渲染的是 `<html>`，塞进 jsdom 的 container 里会得到嵌套 html/body。
 * 它是同步的服务端组件，所以直接当函数调用、检查返回的元素树即可——
 * 既避开嵌套问题，也比字符串匹配精确。
 */
function layoutElement(): React.ReactElement<Record<string, unknown>> {
  return RootLayout({ children: null }) as React.ReactElement<Record<string, unknown>>;
}

describe('RootLayout 节气主题注入', () => {
  it('<html> 带 lang 与 data-season / data-term', () => {
    const el = layoutElement();
    const term = getSolarTerm(todayInShanghai());
    expect(el.props.lang).toBe('zh-CN');
    expect(el.props['data-season']).toBe(term.season);
    expect(el.props['data-term']).toBe(term.slug);
  });

  it('<html> 内联当日节气的 7 个 CSS 变量', () => {
    const style = layoutElement().props.style as Record<string, string>;
    for (const name of [
      '--season-bg',
      '--season-surface',
      '--season-border',
      '--season-accent',
      '--season-text',
      '--season-gradient-from',
      '--season-gradient-to',
    ]) {
      expect({ name, present: typeof style[name] === 'string' && style[name] !== '' }).toEqual({
        name,
        present: true,
      });
    }
  });

  it('注入的通道值与当日节气色板一致', () => {
    const style = layoutElement().props.style as Record<string, string>;
    const term = getSolarTerm(todayInShanghai());
    expect(style['--season-gradient-from']).toBe(term.bgGradient.from);
    expect(style['--season-gradient-to']).toBe(term.bgGradient.to);
    // rgb() 语法要的是 `R G B`，不能是 hex
    expect(style['--season-bg']).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/);
  });

  it('<body> 使用节气背景与正文色', () => {
    const body = layoutElement().props.children as React.ReactElement<{ className: string }>;
    expect(body.props.className).toContain('bg-season-bg');
    expect(body.props.className).toContain('text-season-text');
  });
});

describe('表面色接入节气 token', () => {
  it('Card 用 season.surface / season.border', () => {
    const { container } = render(<Card>x</Card>);
    const div = container.firstChild as HTMLElement;
    expect(div.className).toContain('bg-season-surface');
    expect(div.className).toContain('border-season-border');
  });

  it('Header / Footer 用 season.surface', () => {
    const header = render(<Header />).container.querySelector('header') as HTMLElement;
    const footer = render(<Footer />).container.querySelector('footer') as HTMLElement;
    expect(header.className).toContain('bg-season-surface');
    expect(header.className).toContain('border-season-border');
    expect(footer.className).toContain('bg-season-surface');
    expect(footer.className).toContain('border-season-border');
  });

  it('src 下不再有硬编码的表面底色（bg-white / bg-gray-50）', () => {
    const offenders = TSX_FILES.filter((f) => /\bbg-(white|gray-50)\b/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('语义色 holiday.* 未被节气主题吞掉', () => {
    const badge = readFileSync(join(SRC, 'components/ui/Badge.tsx'), 'utf8');
    for (const token of ['bg-holiday-legal/10', 'bg-holiday-rest/15', 'bg-holiday-work']) {
      expect(badge).toContain(token);
    }
    // 老黄历版面是在用的组件（旧的 AlmanacPanel/YiJiList 已作为死代码删除）。
    const laohuangli = readFileSync(join(SRC, 'components/almanac/Laohuangli.tsx'), 'utf8');
    expect(laohuangli).toContain('text-holiday-yi');
    expect(laohuangli).toContain('text-holiday-ji');
  });
});

describe('可访问性', () => {
  it('Button 带可见焦点环', () => {
    const { container } = render(<Button>ok</Button>);
    const btn = container.firstChild as HTMLButtonElement;
    expect(btn.className).toContain('focus-visible:ring-2');
    expect(btn.className).toContain('focus-visible:ring-holiday-legal');
  });

  it('所有交互组件都引入了统一的 FOCUS_RING', () => {
    const interactive = [
      'components/ui/Button.tsx',
      'components/ui/DatePicker.tsx',
      'components/horoscope/ZodiacPicker.tsx',
      'components/layout/Header.tsx',
      'components/calculator/PayForm.tsx',
      'components/calendar/perpetual/CalendarDayCell.tsx',
      'app/holidays/page.tsx',
      'app/calculator/page.tsx',
    ];
    for (const rel of interactive) {
      const source = readFileSync(join(SRC, rel), 'utf8');
      expect({ rel, hasFocusRing: source.includes('FOCUS_RING') }).toEqual({
        rel,
        hasFocusRing: true,
      });
    }
  });

  it('不使用对比度不足的 text-gray-400 / text-gray-500', () => {
    // 两者在浅色节气底上分别只有 ~2.3:1 与 ~4.0:1，达不到 WCAG AA 的 4.5:1。
    const offenders = TSX_FILES.filter((f) =>
      /\btext-gray-(400|500)\b/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('提交按钮在计算中时带 aria-busy', () => {
    const source = readFileSync(join(SRC, 'components/calculator/PayForm.tsx'), 'utf8');
    expect(source).toContain('aria-busy={submitting}');
  });
});
