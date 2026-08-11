import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ScoreBar } from '../src/components/horoscope/ScoreBar';
import { HoroscopeCard } from '../src/components/horoscope/HoroscopeCard';
import { ZodiacPicker } from '../src/components/horoscope/ZodiacPicker';
import { ZODIAC_SIGNS } from '../src/lib/zodiac';
import type { HoroscopeResponseItem } from '../src/lib/api';

function baseHoroscope(overrides: Partial<HoroscopeResponseItem> = {}): HoroscopeResponseItem {
  return {
    date: '2026-08-10',
    sign: 'leo',
    nameZh: '狮子',
    dateFrom: '07-23',
    dateTo: '08-22',
    element: '火象',
    scores: { overall: 4, love: 3, career: 5, wealth: 2, health: 4 },
    text: {
      overall: '整体运势上扬',
      love: '桃花不错',
      career: '工作顺利',
      wealth: '财运一般',
      health: '注意休息',
    },
    luckyColor: '金色',
    luckyNumber: 6,
    ...overrides,
  };
}

describe('ScoreBar', () => {
  it('renders exactly 5 segments', () => {
    const { container } = render(<ScoreBar label="综合" score={3} />);
    const segments = container.querySelectorAll('[data-segment]');
    expect(segments).toHaveLength(5);
  });

  it('fills exactly score=1 segment at the lower boundary', () => {
    const { container } = render(<ScoreBar label="综合" score={1} />);
    const filled = container.querySelectorAll('[data-segment].bg-holiday-legal');
    // filled = 全饱和 holiday.legal；not-filled 用 /10 修饰符，是同一个 base token
    // 但 css 工具类不同，只数实填充：score=1 时第 1 个段高亮
    expect(filled.length).toBe(1);
    expect(container.querySelector('[data-score]')?.getAttribute('data-score')).toBe('1');
  });

  it('fills all 5 segments at score=5', () => {
    const { container } = render(<ScoreBar label="综合" score={5} />);
    const filled = container.querySelectorAll('[data-segment].bg-holiday-legal');
    expect(filled.length).toBe(5);
    expect(container.querySelector('[data-score]')?.getAttribute('data-score')).toBe('5');
  });

  it('clamps out-of-range scores into 1..5', () => {
    const { container: low } = render(<ScoreBar label="x" score={0} />);
    expect(low.querySelector('[data-score]')?.getAttribute('data-score')).toBe('1');
    const { container: high } = render(<ScoreBar label="x" score={9} />);
    expect(high.querySelector('[data-score]')?.getAttribute('data-score')).toBe('5');
    const { container: neg } = render(<ScoreBar label="x" score={-3} />);
    expect(neg.querySelector('[data-score]')?.getAttribute('data-score')).toBe('1');
    const { container: mid } = render(<ScoreBar label="x" score={3.6} />);
    expect(mid.querySelector('[data-score]')?.getAttribute('data-score')).toBe('4');
  });

  it('does not hardcode red-500/600/etc classes (regression for the brief bug)', () => {
    const { container } = render(<ScoreBar label="x" score={3} />);
    expect(container.innerHTML).not.toMatch(/\b(?:bg|text|border)-red-\d/);
  });
});

describe('HoroscopeCard — five score categories', () => {
  it('renders all five 中文 labels next to their scores', () => {
    const { container } = render(<HoroscopeCard data={baseHoroscope()} />);
    // 五个 ScoreBar + 五个 text 行，两套都用同样的中文标签
    expect(container.textContent).toContain('综合');
    expect(container.textContent).toContain('爱情');
    expect(container.textContent).toContain('事业');
    expect(container.textContent).toContain('财运');
    expect(container.textContent).toContain('健康');
  });

  it('shows the element tag next to the nameZh heading', () => {
    const { container } = render(<HoroscopeCard data={baseHoroscope({ element: '水象' })} />);
    expect(container.textContent).toContain('狮子');
    expect(container.textContent).toContain('水象');
  });
});

describe('HoroscopeCard — nullable luckyColor / luckyNumber', () => {
  it('omits both labels when both are null and never renders "null"', () => {
    const data = baseHoroscope({ luckyColor: null, luckyNumber: null });
    const { container } = render(<HoroscopeCard data={data} />);
    expect(container.textContent).not.toContain('null');
    expect(container.textContent).not.toContain('幸运色');
    expect(container.textContent).not.toContain('幸运数字');
  });

  it('renders 幸运色 only when luckyColor is non-null', () => {
    const data = baseHoroscope({ luckyColor: '蓝色', luckyNumber: null });
    const { container } = render(<HoroscopeCard data={data} />);
    expect(container.textContent).toContain('幸运色');
    expect(container.textContent).toContain('蓝色');
    expect(container.textContent).not.toContain('幸运数字');
    expect(container.textContent).not.toContain('null');
  });

  it('renders 幸运数字 only when luckyNumber is non-null', () => {
    const data = baseHoroscope({ luckyColor: null, luckyNumber: 8 });
    const { container } = render(<HoroscopeCard data={data} />);
    expect(container.textContent).toContain('幸运数字');
    expect(container.textContent).toContain('8');
    expect(container.textContent).not.toContain('幸运色');
    expect(container.textContent).not.toContain('null');
  });
});

describe('HoroscopeCard — partial text fields', () => {
  it('skips lines whose text value is null', () => {
    const data = baseHoroscope({
      text: {
        overall: 'OK',
        love: null,
        career: null,
        wealth: null,
        health: null,
      },
    });
    const { container } = render(<HoroscopeCard data={data} />);
    expect(container.textContent).toContain('OK');
    expect(container.textContent).not.toContain('null');
    // 缺失的行连标签都不出现
    expect(container.textContent).not.toMatch(/爱情：/);
    expect(container.textContent).not.toMatch(/事业：/);
    expect(container.textContent).not.toMatch(/财运：/);
    expect(container.textContent).not.toMatch(/健康：/);
  });

  it('skips lines whose text value is empty string', () => {
    const data = baseHoroscope({
      text: {
        overall: '',
        love: '',
        career: '',
        wealth: '',
        health: '',
      },
    });
    const { container } = render(<HoroscopeCard data={data} />);
    expect(container.textContent).not.toMatch(/综合：/);
    expect(container.textContent).not.toMatch(/爱情：/);
  });
});

describe('ZodiacPicker', () => {
  it('renders all 12 signs with the correct hrefs', () => {
    const { container } = render(<ZodiacPicker />);
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(12);
    for (const z of ZODIAC_SIGNS) {
      const href = `/horoscope/${z.sign}`;
      const a = container.querySelector(`a[href="${href}"]`);
      expect(a).not.toBeNull();
      expect(a?.textContent).toBe(z.nameZh);
    }
  });

  it('marks only the active sign distinctly', () => {
    const { container } = render(<ZodiacPicker active="leo" />);
    const links = container.querySelectorAll('a');
    const activeLinks = Array.from(links).filter((a) => a.getAttribute('data-active') === 'true');
    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]?.getAttribute('href')).toBe('/horoscope/leo');
    expect(activeLinks[0]?.className).toContain('bg-holiday-legal/10');
    expect(activeLinks[0]?.getAttribute('aria-current')).toBe('page');
  });

  it('does not hardcode red-500/600/etc classes (regression for the brief bug)', () => {
    const { container } = render(<ZodiacPicker active="aries" />);
    expect(container.innerHTML).not.toMatch(/\b(?:bg|text|border)-red-\d/);
  });

  it('marks no sign as active when no active prop is given', () => {
    const { container } = render(<ZodiacPicker />);
    const active = container.querySelectorAll('[data-active="true"]');
    expect(active).toHaveLength(0);
  });
});
