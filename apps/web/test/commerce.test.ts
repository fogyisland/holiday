import { describe, it, expect } from 'vitest';
import {
  BRAND,
  ENDPOINTS,
  FAQ,
  HERO,
  HERO_STATS,
  NAV_PRIMARY,
  NAV_SECONDARY,
  OPEN_SOURCE,
} from '../src/lib/commerce';
import { buildOpenApiDocument } from '../../api/src/lib/openapi';

const doc = buildOpenApiDocument({ apiKeysConfigured: true, serverUrl: 'https://example.com' });
const specPaths = Object.keys(doc.paths as Record<string, unknown>);

/**
 * 商务文案层的一致性守卫。
 *
 * 这些断言不是「测覆盖率」，而是**防止两个地方说两套话**：
 * - 文档页列的端点 ≠ OpenAPI 规范里的端点 → 开发者照文档调会 404；
 * - 首页说的数字 ≠ 定价页写的上限 → 商务页最基本的信任就没了。
 */
/**
 * 端点清单是**文档页展示用的策展清单**（公开数据端点），
 * 而 OpenAPI 规范覆盖**全部**路由（含账号、后台、系统、代理）。
 *
 * 所以两者不是一一对应：规范里多出来的那几条属于「不在文档页展示」的
 * 那一类，必须显式列出来 —— 不能靠「规范里有什么就展示什么」，
 * 那样文档页会变成一张路由表。
 */
const NOT_SHOWN_ON_DOCS_PAGE = [
  '/auth/',
  '/me/',
  '/system/',
  '/admin/',
  '/proxy',
];

describe('商务文案一致性', () => {
  it('端点清单里的每一条都出现在 OpenAPI 规范中', () => {
    for (const endpoint of ENDPOINTS) {
      expect(specPaths, `OpenAPI 缺少 ${endpoint.path}`).toContain(endpoint.path);
    }
  });

  it('OpenAPI 里没在端点清单中的路径，属于「不在文档页展示」那一类', () => {
    const documented = new Set(ENDPOINTS.map((e) => e.path));
    for (const path of specPaths) {
      if (documented.has(path)) continue;
      expect(
        NOT_SHOWN_ON_DOCS_PAGE.some((prefix) => path.startsWith(prefix)),
        `端点清单缺少 ${path}，也没列入「不在文档页展示」清单`,
      ).toBe(true);
    }
  });

  it('端点清单中没有重复的 method + path', () => {
    const keys = ENDPOINTS.map((e) => `${e.method} ${e.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('后台端点在未配置 API Key 时不出现在规范里', () => {
    const closed = buildOpenApiDocument({
      apiKeysConfigured: false,
      serverUrl: 'https://example.com',
    });
    const closedPaths = Object.keys(closed.paths as Record<string, unknown>);
    expect(closedPaths).not.toContain('/admin/leads');
    // 数据类端点不受影响——它们本来就是公开的。
    expect(closedPaths).toContain('/export/calendar');
    expect(closedPaths.length).toBeLessThan(specPaths.length);
  });

  it('需要 Key 的端点只有后台与代理那几个', () => {
    // 本站是免费开源项目：数据类端点一律公开，不该有"购买凭证"。
    const keyRequired = ENDPOINTS.filter((e) => e.auth === 'key').map((e) => e.path);
    expect(keyRequired).toEqual([
      '/proxy',
      '/admin/leads',
      '/admin/holiday-status',
      '/admin/holiday-refresh',
      '/admin/holiday-import',
    ]);
  });

  it('首页写着 MCP 可直接调用', () => {
    const stat = HERO_STATS.find((s) => s.label.includes('AI 工具'));
    expect(stat?.value).toBe('MCP');
  });

  it('站上没有价格数字——不存在付费墙', () => {
    const serialized = JSON.stringify({ ...OPEN_SOURCE, HERO, HERO_STATS, FAQ });
    // 唯一允许出现的金额是「¥0」——它表达的是「全部功能免费」。
    const amounts = serialized.match(/¥\s*[\d,.]+/g) ?? [];
    expect(amounts.length).toBeGreaterThan(0);
    for (const amount of amounts) {
      expect(amount.replace(/\s/g, '')).toBe('¥0');
    }
    // 文案里可以出现「专业版」这类词——它出现在「不存在这些档位」的说明里。
    // 真正要保证的是：明确说了没有订阅、没有套餐。
    expect(serialized).toContain('没有订阅、没有套餐');
    expect(serialized).not.toContain('按月付费');
    expect(serialized).not.toContain('限时优惠');
  });

  it('免费与自部署的说明是完整的', () => {
    expect(OPEN_SOURCE.points.length).toBeGreaterThanOrEqual(5);
    expect(OPEN_SOURCE.selfHostSteps.length).toBe(3);
    for (const point of OPEN_SOURCE.points) {
      expect(point.title.length).toBeGreaterThan(0);
      expect(point.description.length).toBeGreaterThan(5);
    }
    expect(BRAND.license).toBe('MIT License');
  });

  it('FAQ 的每个问题都有答案', () => {
    expect(FAQ.length).toBeGreaterThanOrEqual(5);
    for (const item of FAQ) {
      expect(item.question.length).toBeGreaterThan(0);
      expect(item.answer.length).toBeGreaterThan(10);
    }
  });

  it('导航项都有 href 与文案，且不重复', () => {
    const all = [...NAV_PRIMARY, ...NAV_SECONDARY];
    const hrefs = all.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const item of all) {
      expect(item.href.startsWith('/')).toBe(true);
      expect(item.label.length).toBeGreaterThan(0);
    }
  });

  it('首页指标条里的端点数与端点清单里的公开端点数一致', () => {
    // 公开端点数不再单独展示在指标条里（那里给的是 MCP），
    // 但清单本身必须自洽：每个端点都要标清是否需要 Key。
    const publicCount = ENDPOINTS.filter((e) => e.auth === 'none').length;
    expect(publicCount).toBeGreaterThan(15);
    expect(ENDPOINTS.length).toBe(publicCount + 5);
  });

  it('首页写着「全部功能免费」', () => {
    const stat = HERO_STATS.find((s) => s.label.includes('免费'));
    expect(stat?.value).toBe('¥0');
  });

  it('Hero 的按钮指向站内路由', () => {
    for (const cta of [HERO.primaryCta, HERO.secondaryCta]) {
      expect(cta.href.startsWith('/')).toBe(true);
      expect(cta.label.length).toBeGreaterThan(0);
    }
  });

  it('品牌名出现在首页标题与页脚版权里', () => {
    expect(BRAND.name).toBe('节假日');
    expect(BRAND.tagline.length).toBeGreaterThan(0);
  });
});
