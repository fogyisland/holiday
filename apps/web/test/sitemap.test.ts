import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { ZODIAC_SIGN_SLUGS } from '@holiday/shared';
import sitemap from '../src/app/sitemap';
import robots from '../src/app/robots';
import HolidaysIndex from '../src/app/holidays/page';
import { STATIC_YEARS, currentYear, holidayYears } from '../src/lib/years';
import { calendarSitemapYears } from '../src/lib/calendar';

const entries = sitemap();
const urls = entries.map((e) => e.url);

/** 去掉 origin，只留路径——断言写成 '/holidays' 比拼一遍 base URL 可读。 */
function paths(): string[] {
  return urls.map((u) => new URL(u).pathname);
}

describe('sitemap', () => {
  it('includes the home page at priority 1', () => {
    const home = entries.find((e) => new URL(e.url).pathname === '/');
    expect(home).toBeDefined();
    expect(home?.priority).toBe(1);
  });

  it('includes every top-level content route', () => {
    const p = paths();
    for (const route of [
      '/',
      '/holidays',
      '/almanac',
      '/horoscope',
      '/calculator',
      '/pension',
      '/schedule',
      '/subjects',
      '/timetable',
      '/about',
      '/calendar',
      '/open-source',
      '/api-docs',
      '/solutions',
      '/contact',
      '/legal/terms',
      '/legal/privacy',
    ]) {
      expect(p).toContain(route);
    }
  });

  it('includes the curated calendar years', () => {
    const p = paths();
    for (const year of calendarSitemapYears()) {
      expect(p).toContain(`/calendar/${year}`);
    }
  });

  it('does NOT flood the sitemap with all 201 calendar years', () => {
    // 万年历支持 1900–2100，全收会变成 200 条高度重复的条目。
    const calendarYears = paths().filter((u) => /^\/calendar\/\d{4}$/.test(u));
    expect(calendarYears.length).toBe(calendarSitemapYears().length);
    expect(calendarYears.length).toBeLessThan(10);
  });

  it('includes one entry per STATIC_YEARS year', () => {
    const p = paths();
    for (const year of STATIC_YEARS) {
      expect(p).toContain(`/holidays/${year}`);
    }
  });

  it('STATIC_YEARS 由当前年份派生，不是写死的常量', () => {
    const nowYear = currentYear();
    expect(STATIC_YEARS).toEqual([nowYear - 1, nowYear, nowYear + 1]);
  });

  it('includes all 12 zodiac routes derived from shared', () => {
    const p = paths();
    expect(ZODIAC_SIGN_SLUGS).toHaveLength(12);
    for (const sign of ZODIAC_SIGN_SLUGS) {
      expect(p).toContain(`/horoscope/${sign}`);
    }
  });

  it('excludes routes that do not exist', () => {
    const p = paths();
    for (const bogus of ['/blog', '/admin', '/login', '/api', '/horoscope/ophiuchus']) {
      expect(p).not.toContain(bogus);
    }
  });

  it('excludes per-date almanac pages, which are unbounded', () => {
    // /almanac/[date] 每天一条，列进 sitemap 会无限膨胀。只收录 /almanac 入口。
    const dated = paths().filter((u) => /^\/almanac\/\d{4}-\d{2}-\d{2}$/.test(u));
    expect(dated).toEqual([]);
  });

  it('excludes years outside STATIC_YEARS, which have no data', () => {
    const p = paths();
    expect(p).not.toContain('/holidays/1999');
    expect(p).not.toContain('/holidays/2050');
    // 越界的年份更不可能收录——否则等于给爬虫送 404。
    expect(p).not.toContain(`/holidays/${currentYear() + 5}`);
  });

  it('emits absolute URLs sharing one origin', () => {
    const origins = new Set(urls.map((u) => new URL(u).origin));
    expect(origins.size).toBe(1);
    for (const u of urls) {
      expect(u.startsWith('http')).toBe(true);
    }
  });

  it('has no duplicate URLs', () => {
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('gives every entry a valid changeFrequency and a priority in [0,1]', () => {
    const allowed = ['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'];
    for (const e of entries) {
      expect(allowed).toContain(e.changeFrequency);
      expect(e.priority).toBeGreaterThanOrEqual(0);
      expect(e.priority).toBeLessThanOrEqual(1);
    }
  });

  it('ranks utility pages below content pages', () => {
    const priorityOf = (path: string) =>
      entries.find((e) => new URL(e.url).pathname === path)?.priority ?? -1;
    expect(priorityOf('/about')).toBeLessThan(priorityOf('/holidays'));
    expect(priorityOf('/calculator')).toBeLessThan(priorityOf('/horoscope'));
  });

  it('covers exactly the expected route count', () => {
    // 17 个固定路由 + STATIC_YEARS + 精选万年历年份 + 12 星座。
    // 数量写死，新增路由必须回来改这个断言。
    expect(entries).toHaveLength(
      17 + STATIC_YEARS.length + calendarSitemapYears().length + ZODIAC_SIGN_SLUGS.length,
    );
  });

  it('不收录后台入口（/scraping 会 302 到 /admin 登录墙）', () => {
    // 收录它等于让搜索引擎把「后台登录页」当作 /scraping 的内容索引。
    expect(paths()).not.toContain('/scraping');
    expect(paths()).not.toContain('/admin');
  });
});

/**
 * 索引页的年份与 sitemap 共用同一套来源（`lib/years.ts`），所以放在一起断言。
 * 关键点：年份必须**由当前年份派生**，写死的常量过了年就失效——
 * 2028 年打开索引页还只显示 2026、2027，用户找不到 2028。
 */
describe('holidays 年份来源', () => {
  it('年份由当前年份派生：去年 / 今年 / 明年', () => {
    const nowYear = currentYear();
    expect(holidayYears(nowYear)).toEqual([nowYear - 1, nowYear, nowYear + 1]);
  });

  it('注入固定年份时结果稳定——证明不是写死的常量', () => {
    expect(holidayYears(2028)).toEqual([2027, 2028, 2029]);
    expect(holidayYears(2030)).toEqual([2029, 2030, 2031]);
  });

  it('超出 /holidays/[year] 支持区间的年份被过滤掉', () => {
    // 1950 是下界，1949 的页面会 404，不该出现在索引页上。
    expect(holidayYears(1950)).toEqual([1950, 1951]);
  });

  it('索引页渲染出派生的年份链接', () => {
    const { container } = render(createElement(HolidaysIndex));
    const nowYear = currentYear();
    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      `/holidays/${nowYear - 1}`,
      `/holidays/${nowYear}`,
      `/holidays/${nowYear + 1}`,
    ]);
    // 相对称呼让用户一眼知道该点哪个
    expect(container.textContent).toContain('今年年历视图');
  });
});

describe('robots', () => {
  const r = robots();

  it('allows all user agents at the site root', () => {
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules?.userAgent).toBe('*');
    expect(rules?.allow).toBe('/');
  });

  it('disallows the Next.js internal asset directory', () => {
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules?.disallow).toBe('/_next/');
  });

  it('points at an absolute sitemap URL', () => {
    expect(typeof r.sitemap).toBe('string');
    expect(String(r.sitemap)).toMatch(/^https?:\/\/.+\/sitemap\.xml$/);
  });

  it('agrees with the sitemap on the site origin', () => {
    const sitemapOrigin = new URL(urls[0]!).origin;
    expect(new URL(String(r.sitemap)).origin).toBe(sitemapOrigin);
  });
});
