import { describe, it, expect } from 'vitest';
import type { Metadata } from 'next';
import { metadata as rootMetadata } from '../src/app/layout';
import { metadata as homeMetadata } from '../src/app/page';
import { metadata as holidaysMetadata } from '../src/app/holidays/page';
import { metadata as almanacMetadata } from '../src/app/almanac/page';
import { metadata as horoscopeMetadata } from '../src/app/horoscope/page';
import { metadata as calculatorMetadata } from '../src/app/calculator/page';
import { metadata as aboutMetadata } from '../src/app/about/page';
import { metadata as openSourceMetadata } from '../src/app/open-source/page';
import { metadata as apiDocsMetadata } from '../src/app/api-docs/page';
import { metadata as solutionsMetadata } from '../src/app/solutions/page';
import { metadata as contactMetadata } from '../src/app/contact/page';
import { metadata as termsMetadata } from '../src/app/legal/terms/page';
import { metadata as privacyMetadata } from '../src/app/legal/privacy/page';
import { generateMetadata as yearMetadata } from '../src/app/holidays/[year]/page';
import { generateMetadata as dateMetadata } from '../src/app/almanac/[date]/page';
import { generateMetadata as signMetadata } from '../src/app/horoscope/[sign]/page';

/** metadata.title 可能是字符串或 `{ default | absolute | template }`，取出可断言的文本。 */
function titleText(m: Metadata): string {
  const t = m.title;
  if (typeof t === 'string') return t;
  if (t && typeof t === 'object') {
    if ('absolute' in t && typeof t.absolute === 'string') return t.absolute;
    if ('default' in t && typeof t.default === 'string') return t.default;
  }
  return '';
}

describe('root layout metadata', () => {
  it('defines a title template so pages need not repeat the site name', () => {
    const t = rootMetadata.title;
    expect(t).toBeTypeOf('object');
    expect((t as { template?: string }).template).toBe('%s · 节假日');
  });

  it('sets metadataBase so openGraph/sitemap URLs resolve absolutely', () => {
    expect(rootMetadata.metadataBase).toBeInstanceOf(URL);
  });

  it('declares zh_CN openGraph defaults', () => {
    expect(rootMetadata.openGraph?.locale).toBe('zh_CN');
    expect(rootMetadata.openGraph?.siteName).toBe('节假日');
  });

  it('has a Chinese description', () => {
    expect(rootMetadata.description).toContain('节假日');
  });
});

describe('static page metadata', () => {
  const pages: Array<[string, Metadata, string]> = [
    ['home', homeMetadata, '节假日'],
    ['holidays', holidaysMetadata, '节假日'],
    ['almanac', almanacMetadata, '今日老黄历'],
    ['horoscope', horoscopeMetadata, '今日星座'],
    ['calculator', calculatorMetadata, '薪酬计算器'],
    ['about', aboutMetadata, '关于'],
    ['open-source', openSourceMetadata, '开源与免费'],
    ['api-docs', apiDocsMetadata, 'API 文档'],
    ['solutions', solutionsMetadata, '解决方案'],
    ['contact', contactMetadata, '获取 API Key'],
    ['terms', termsMetadata, '服务条款'],
    ['privacy', privacyMetadata, '隐私政策'],
  ];

  for (const [name, m, expected] of pages) {
    it(`${name} exports a title containing "${expected}"`, () => {
      expect(titleText(m)).toContain(expected);
    });

    it(`${name} exports a non-empty description`, () => {
      expect(m.description).toBeTypeOf('string');
      expect((m.description ?? '').length).toBeGreaterThan(0);
    });
  }

  it('home overrides the template with an absolute title', () => {
    // 首页标题自带站名，套 template 会变成「… 节假日 · 节假日」。
    const t = homeMetadata.title as { absolute?: string };
    expect(t.absolute).toBe('节假日 · 免费开源的中国节假日与万年历数据服务');
  });

  it('holidays index avoids the "节假日 · 节假日" stutter', () => {
    // 这页标题恰好等于站名，套 template 会重复两遍。用 absolute 输出单个。
    const t = holidaysMetadata.title as { absolute?: string };
    expect(t.absolute).toBe('节假日');
  });

  it('pages whose title differs from the site name use the template', () => {
    for (const m of [almanacMetadata, horoscopeMetadata, calculatorMetadata, aboutMetadata]) {
      expect(m.title).toBeTypeOf('string');
      expect(m.title).not.toBe('节假日');
    }
  });
});

describe('dynamic page metadata', () => {
  it('holidays/[year] puts the year in the title', async () => {
    const m = await yearMetadata({ params: Promise.resolve({ year: '2026' }) });
    expect(titleText(m)).toBe('2026 年节假日');
  });

  it('almanac/[date] puts the date in the title', async () => {
    const m = await dateMetadata({ params: Promise.resolve({ date: '2026-08-11' }) });
    expect(titleText(m)).toBe('2026-08-11 老黄历');
  });

  it('almanac/[date] does not echo an invalid date back into the title', async () => {
    const m = await dateMetadata({ params: Promise.resolve({ date: '<script>' }) });
    expect(titleText(m)).toBe('黄历');
  });

  it('almanac/[date] rejects a well-shaped but non-existent calendar day', async () => {
    const m = await dateMetadata({ params: Promise.resolve({ date: '2026-02-30' }) });
    expect(titleText(m)).toBe('黄历');
  });

  it('horoscope/[sign] resolves nameZh from shared, not from the API', async () => {
    const m = await signMetadata({ params: Promise.resolve({ sign: 'capricorn' }) });
    expect(titleText(m)).toBe('摩羯座 · 今日运势');
  });

  it('horoscope/[sign] falls back for an unknown sign', async () => {
    const m = await signMetadata({ params: Promise.resolve({ sign: 'ophiuchus' }) });
    expect(titleText(m)).toBe('星座');
  });
});
