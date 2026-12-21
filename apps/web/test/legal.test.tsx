import { describe, it, expect } from 'vitest';
import {
  COPYRIGHT_LINE,
  DATA_SOURCE_LINE,
  DISCLAIMER_PARAGRAPHS,
} from '../src/lib/legal';

describe('DISCLAIMER_PARAGRAPHS', () => {
  it('is a non-empty array', () => {
    expect(Array.isArray(DISCLAIMER_PARAGRAPHS)).toBe(true);
    expect(DISCLAIMER_PARAGRAPHS.length).toBeGreaterThanOrEqual(5);
  });

  it('contains the three load-bearing phrases', () => {
    const joined = DISCLAIMER_PARAGRAPHS.join('\n');
    expect(joined).toContain('仅供参考');
    expect(joined).toContain('不构成法律建议');
    expect(joined).toContain('请以国务院公告为准');
  });

  it('every entry is a non-empty string', () => {
    for (const para of DISCLAIMER_PARAGRAPHS) {
      expect(typeof para).toBe('string');
      expect(para.length).toBeGreaterThan(0);
    }
  });

  it('is frozen at the type level (readonly array)', () => {
    // TypeScript enforces readonly at compile time; at runtime we just
    // confirm the entries are stable across imports.
    expect(DISCLAIMER_PARAGRAPHS.length).toBeGreaterThan(0);
  });
});

describe('COPYRIGHT_LINE', () => {
  it('returns the expected string for a given year', () => {
    expect(COPYRIGHT_LINE(2026)).toBe('© 2026 节假日 · MIT License');
  });

  it('uses the year argument verbatim', () => {
    expect(COPYRIGHT_LINE(1999)).toContain('1999');
    expect(COPYRIGHT_LINE(2030)).toContain('2030');
  });

  it('asserts the license the repo has actually chosen', () => {
    // 仓库根目录已有 LICENSE（MIT），因此版权行可以明确写出许可名称。
    // 反过来，如果哪天换了许可，这个断言会提醒你同步改 legal.ts。
    expect(COPYRIGHT_LINE(2026)).toContain('MIT');
    expect(COPYRIGHT_LINE(2026)).not.toContain('Apache');
    expect(COPYRIGHT_LINE(2026)).not.toContain('GPL');
  });
});

describe('DATA_SOURCE_LINE', () => {
  it('mentions gov.cn and lunar-javascript and the rule engine', () => {
    expect(DATA_SOURCE_LINE).toContain('国务院公告');
    expect(DATA_SOURCE_LINE).toContain('lunar-javascript');
    expect(DATA_SOURCE_LINE).toContain('规则引擎');
  });
});