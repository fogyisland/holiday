import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { YiJiList } from '../src/components/almanac/YiJiList';
import { AlmanacPanel } from '../src/components/almanac/AlmanacPanel';
import { DirectionCompass } from '../src/components/almanac/DirectionCompass';
import type { Almanac } from '@holiday/shared';

function baseAlmanac(overrides: Partial<Almanac> = {}): Almanac {
  return {
    date: '2026-10-01',
    lunarYear: '丙午',
    lunarMonth: 9,
    lunarDay: 1,
    monthZh: '九月',
    dayZh: '初一',
    ganzhiYear: '丙午',
    ganzhiMonth: '甲戌',
    ganzhiDay: '壬子',
    yi: ['祭祀', '出行'],
    ji: ['动土', '嫁娶'],
    chong: '冲鼠',
    xingxiu: '心宿',
    jishen: ['天德'],
    xiongshen: ['月煞'],
    caiShen: '正南',
    xiShen: '东南',
    fuShen: '东北',
    pengzu: { gan: '丙不修灶', zhi: '子不问卜' },
    source: 'computed',
    ...overrides,
  };
}

describe('YiJiList', () => {
  it('renders 宜 and 忌 items using the holiday palette tokens', () => {
    const { container } = render(
      <YiJiList yi={['祭祀', '出行']} ji={['动土', '嫁娶']} />
    );
    const yiLabel = container.querySelector('.text-holiday-yi');
    const jiLabel = container.querySelector('.text-holiday-ji');
    expect(yiLabel?.textContent).toBe('宜');
    expect(jiLabel?.textContent).toBe('忌');
    expect(container.textContent).toContain('祭祀');
    expect(container.textContent).toContain('出行');
    expect(container.textContent).toContain('动土');
    expect(container.textContent).toContain('嫁娶');
  });

  it('does not hardcode brand-color classes (regression for the brief bug)', () => {
    const { container } = render(
      <YiJiList yi={['祭祀']} ji={['动土']} />
    );
    expect(container.innerHTML).not.toMatch(/\btext-green-\d/);
    expect(container.innerHTML).not.toMatch(/\btext-red-\d/);
  });

  it('falls back to a placeholder when an array is empty', () => {
    const { container } = render(<YiJiList yi={[]} ji={['动土']} />);
    expect(container.textContent).toContain('宜');
    expect(container.textContent).toContain('忌');
    expect(container.textContent).toContain('动土');
  });
});

describe('DirectionCompass', () => {
  it('renders all three directions when present', () => {
    const { container } = render(
      <DirectionCompass caiShen="正南" xiShen="东南" fuShen="东北" />
    );
    expect(container.textContent).toContain('正南');
    expect(container.textContent).toContain('东南');
    expect(container.textContent).toContain('东北');
  });

  it('replaces null directions with an em-dash placeholder', () => {
    const { container } = render(
      <DirectionCompass caiShen={null} xiShen={null} fuShen={null} />
    );
    expect(container.textContent).not.toContain('null');
    // 三个区块都渲染，每个区块都有一个粗体数字位（占位或真值）
    const placeholders = container.querySelectorAll('.font-semibold');
    expect(placeholders.length).toBe(3);
    placeholders.forEach((p) => {
      expect(p.textContent).toBe('—');
    });
  });

  it('mixes present and missing directions without rendering "null"', () => {
    const { container } = render(
      <DirectionCompass caiShen="正南" xiShen={null} fuShen="东北" />
    );
    expect(container.textContent).toContain('正南');
    expect(container.textContent).toContain('东北');
    expect(container.textContent).not.toContain('null');
  });
});

describe('AlmanacPanel — nullable fields', () => {
  it('renders nothing literally "null" when every nullable field is null', () => {
    // pengzu 走空对象分支——不能给 .gan
    const almanac = baseAlmanac({
      lunarYear: null,
      monthZh: null,
      dayZh: null,
      ganzhiYear: null,
      ganzhiMonth: null,
      ganzhiDay: null,
      chong: null,
      xingxiu: null,
      jishen: [],
      xiongshen: [],
      caiShen: null,
      xiShen: null,
      fuShen: null,
      pengzu: {},
    });
    const { container } = render(<AlmanacPanel almanac={almanac} />);
    expect(container.textContent).not.toContain('null');
    // 仍渲染日期行（date 不可空）+ 宜/忌 + 三个占位方位
    expect(container.textContent).toContain('2026-10-01');
    expect(container.textContent).toContain('宜');
    expect(container.textContent).toContain('忌');
    expect(container.textContent).toContain('祭祀');
  });

  it('renders the lunar line when only some lunar parts are present', () => {
    const almanac = baseAlmanac({ lunarYear: null, monthZh: '九月', dayZh: '初一' });
    const { container } = render(<AlmanacPanel almanac={almanac} />);
    expect(container.textContent).toContain('九月初一');
    expect(container.textContent).not.toContain('null');
  });

  it('omits the ganzhi line when all ganzhi fields are null', () => {
    const almanac = baseAlmanac({ ganzhiYear: null, ganzhiMonth: null, ganzhiDay: null });
    const { container } = render(<AlmanacPanel almanac={almanac} />);
    expect(container.textContent).not.toContain('干支');
    expect(container.textContent).not.toContain('null');
  });

  it('shows chong + xingxiu when both present, and degrades gracefully when one is missing', () => {
    const both = baseAlmanac();
    const { container: c1 } = render(<AlmanacPanel almanac={both} />);
    expect(c1.textContent).toContain('冲鼠');
    expect(c1.textContent).toContain('心宿');

    const onlyChong = baseAlmanac({ xingxiu: null });
    const { container: c2 } = render(<AlmanacPanel almanac={onlyChong} />);
    expect(c2.textContent).toContain('冲鼠');
    expect(c2.textContent).not.toContain('null');

    const onlyXingxiu = baseAlmanac({ chong: null });
    const { container: c3 } = render(<AlmanacPanel almanac={onlyXingxiu} />);
    expect(c3.textContent).toContain('心宿');
    expect(c3.textContent).not.toContain('null');

    const neither = baseAlmanac({ chong: null, xingxiu: null });
    const { container: c4 } = render(<AlmanacPanel almanac={neither} />);
    expect(c4.textContent).not.toContain('冲煞');
  });
});

describe('AlmanacPanel — pengzu union type', () => {
  it('renders both pengzu lines when the populated variant is present', () => {
    const almanac = baseAlmanac({
      pengzu: { gan: '丙不修灶', zhi: '子不问卜' },
    });
    const { container } = render(<AlmanacPanel almanac={almanac} />);
    expect(container.textContent).toContain('彭祖百忌');
    expect(container.textContent).toContain('丙不修灶');
    expect(container.textContent).toContain('子不问卜');
  });

  it('renders nothing for the 彭祖百忌 section when the empty variant is present', () => {
    const almanac = baseAlmanac({ pengzu: {} });
    const { container } = render(<AlmanacPanel almanac={almanac} />);
    expect(container.textContent).not.toContain('彭祖百忌');
    expect(container.textContent).not.toContain('null');
  });

  it('tolerates one pengzu field being empty even when the other is present', () => {
    // TypeScript 不会让你在非空字符串之外传入其他值——但运行时数据可能不规范。
    const almanac = baseAlmanac({
      pengzu: { gan: '丙不修灶', zhi: '' },
    } as Almanac);
    const { container } = render(<AlmanacPanel almanac={almanac} />);
    expect(container.textContent).toContain('彭祖百忌');
    expect(container.textContent).toContain('丙不修灶');
  });
});
