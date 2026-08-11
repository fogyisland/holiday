import { describe, it, expect } from 'vitest';
import {
  SOLAR_TERMS,
  getSolarTerm,
  hexToRgbChannels,
  solarTermCssVars,
  type Season,
} from './solarTerms';

const SEASON_TERMS: Record<Season, string[]> = {
  spring: ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨'],
  summer: ['立夏', '小满', '芒种', '夏至', '小暑', '大暑'],
  autumn: ['立秋', '处暑', '白露', '秋分', '寒露', '霜降'],
  winter: ['立冬', '小雪', '大雪', '冬至', '小寒', '大寒'],
};

describe('SOLAR_TERMS', () => {
  it('有且仅有 24 个节气', () => {
    expect(SOLAR_TERMS).toHaveLength(24);
  });

  it('每季恰好 6 个节气，且名称与顺序符合传统排列', () => {
    for (const [season, names] of Object.entries(SEASON_TERMS)) {
      const actual = SOLAR_TERMS.filter((t) => t.season === season).map((t) => t.name);
      expect(actual).toEqual(names);
    }
  });

  it('slug 唯一', () => {
    const slugs = SOLAR_TERMS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(24);
  });

  it('冷暖翻转：10–3 月起始的节气偏暖，4–9 月起始的偏冷', () => {
    for (const term of SOLAR_TERMS) {
      const month = Number(term.start.slice(0, 2));
      const expected = month >= 10 || month <= 3 ? 'warm' : 'cool';
      expect(`${term.name}:${term.tone}`).toBe(`${term.name}:${expected}`);
    }
  });

  it('冷暖各 12 个（全年平衡）', () => {
    expect(SOLAR_TERMS.filter((t) => t.tone === 'warm')).toHaveLength(12);
    expect(SOLAR_TERMS.filter((t) => t.tone === 'cool')).toHaveLength(12);
  });

  it('所有颜色都是 6 位 hex', () => {
    const hex = /^#[0-9a-f]{6}$/;
    for (const t of SOLAR_TERMS) {
      expect(t.accent).toMatch(hex);
      expect(t.bgGradient.from).toMatch(hex);
      expect(t.bgGradient.to).toMatch(hex);
      expect(t.palette.bg).toMatch(hex);
      expect(t.palette.surface).toMatch(hex);
      expect(t.palette.border).toMatch(hex);
      expect(t.palette.text).toMatch(hex);
    }
  });
});

/** WCAG 相对亮度与对比度，用来在 CI 里守住配色的可读性。 */
function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

describe('节气配色对比度（WCAG AA）', () => {
  it('正文色对 surface / bg / 渐变末端 均 ≥ 4.5:1', () => {
    for (const t of SOLAR_TERMS) {
      for (const bg of [t.palette.surface, t.palette.bg, t.bgGradient.to]) {
        expect({ term: t.name, bg, ratio: contrastRatio(t.palette.text, bg) >= 4.5 }).toEqual({
          term: t.name,
          bg,
          ratio: true,
        });
      }
    }
  });

  it('强调色对 surface / bg / 渐变末端 均 ≥ 4.5:1（可安全用作链接文字）', () => {
    for (const t of SOLAR_TERMS) {
      for (const bg of [t.palette.surface, t.palette.bg, t.bgGradient.to]) {
        expect({ term: t.name, bg, ratio: contrastRatio(t.accent, bg) >= 4.5 }).toEqual({
          term: t.name,
          bg,
          ratio: true,
        });
      }
    }
  });
});

describe('getSolarTerm', () => {
  it('立春当日 2026-02-04 → 立春', () => {
    expect(getSolarTerm('2026-02-04').name).toBe('立春');
    expect(getSolarTerm('2026-02-04').slug).toBe('lichun');
    expect(getSolarTerm('2026-02-04').season).toBe('spring');
  });

  it('立春前一日 2026-02-03 → 大寒', () => {
    expect(getSolarTerm('2026-02-03').name).toBe('大寒');
  });

  it('冬至当日 2026-12-22 → 冬至', () => {
    expect(getSolarTerm('2026-12-22').name).toBe('冬至');
    expect(getSolarTerm('2026-12-22').slug).toBe('dongzhi');
  });

  it('冬至跨年：2027-01-01 与 2027-01-05 仍是冬至', () => {
    expect(getSolarTerm('2027-01-01').name).toBe('冬至');
    expect(getSolarTerm('2027-01-05').name).toBe('冬至');
  });

  it('跨年边界：2027-01-06 转入小寒', () => {
    expect(getSolarTerm('2027-01-06').name).toBe('小寒');
  });

  it('边界：2026-03-20 是惊蛰，2026-03-21 是春分', () => {
    expect(getSolarTerm('2026-03-20').name).toBe('惊蛰');
    expect(getSolarTerm('2026-03-21').name).toBe('春分');
  });

  it('边界：2026-09-22 是白露，2026-09-23 是秋分', () => {
    expect(getSolarTerm('2026-09-22').name).toBe('白露');
    expect(getSolarTerm('2026-09-23').name).toBe('秋分');
  });

  it('边界：2026-12-21 是大雪，2026-12-22 是冬至', () => {
    expect(getSolarTerm('2026-12-21').name).toBe('大雪');
    expect(getSolarTerm('2026-12-22').name).toBe('冬至');
  });

  it('每个节气的起始日都能查回它自己', () => {
    for (const t of SOLAR_TERMS) {
      expect(getSolarTerm(`2026-${t.start}`).slug).toBe(t.slug);
    }
  });

  it('闰日 2028-02-29 落在雨水', () => {
    expect(getSolarTerm('2028-02-29').name).toBe('雨水');
  });

  it('全年 366 天都能映射到某个节气', () => {
    let cursor = Date.UTC(2028, 0, 1);
    for (let i = 0; i < 366; i++) {
      const iso = new Date(cursor).toISOString().slice(0, 10);
      expect(SOLAR_TERMS).toContain(getSolarTerm(iso));
      cursor += 86_400_000;
    }
  });

  it('非法日期回退到冬至而不是抛错', () => {
    expect(getSolarTerm('not-a-date').name).toBe('冬至');
    expect(getSolarTerm('').name).toBe('冬至');
  });
});

describe('hexToRgbChannels', () => {
  it('转成 Tailwind 需要的空格分隔通道值', () => {
    expect(hexToRgbChannels('#ffffff')).toBe('255 255 255');
    expect(hexToRgbChannels('#000000')).toBe('0 0 0');
    expect(hexToRgbChannels('#457224')).toBe('69 114 36');
  });
});

describe('solarTermCssVars', () => {
  it('输出全部 7 个自定义属性', () => {
    const css = solarTermCssVars(getSolarTerm('2026-02-04'));
    for (const name of [
      '--season-bg',
      '--season-surface',
      '--season-border',
      '--season-accent',
      '--season-text',
      '--season-gradient-from',
      '--season-gradient-to',
    ]) {
      expect(css).toContain(name);
    }
  });

  it('颜色通道值不含 # （否则 rgb() 语法会失效）', () => {
    const css = solarTermCssVars(getSolarTerm('2026-06-21'));
    expect(css).toContain('--season-bg:241 245 248');
  });
});
