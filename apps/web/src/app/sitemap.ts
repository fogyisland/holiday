import type { MetadataRoute } from 'next';
import { ZODIAC_SIGN_SLUGS } from '@/lib/zodiac';
import { STATIC_YEARS } from '@/lib/years';
import { calendarSitemapYears } from '@/lib/calendar';
import { DEFAULT_PORT } from '@holiday/shared/port';

/**
 * 站点地图。年份从 `lib/years.ts` 的 `STATIC_YEARS` 派生、星座从
 * `@holiday/shared` 的 `ZODIAC_SIGN_SLUGS` 派生——两者都是既有的单一来源，
 * 所以新增一个年份或星座不需要回来改这个文件。
 *
 * 刻意排除的路由：
 * - `/almanac/[date]`：无限枚举（每天一条），列进去只会让 sitemap 无限膨胀。
 *   `/almanac` 会 302 到今天，爬虫顺着它就能进到具体日期页。
 * - `/holidays/[year]` 中 STATIC_YEARS 之外的年份：按需渲染，且大多数没有数据，
 *   列出来等于给爬虫送 404。
 * - `/calendar/[year]` 的全部 201 个年份：只收 `calendarSitemapYears()` 里
 *   精选的那几个，理由见该函数的注释。
 * - `/api/v1/*`：JSON 接口不是给搜索引擎看的页面。
 */

const BASE_URL = process.env.SITE_URL ?? `http://localhost:${DEFAULT_PORT}`;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      lastModified,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${BASE_URL}/open-source`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/api-docs`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/solutions`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      // 会 302 到当前月份，但入口本身是稳定 URL，值得收录。
      url: `${BASE_URL}/calendar`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...calendarSitemapYears().map((year) => ({
      url: `${BASE_URL}/calendar/${year}`,
      lastModified,
      changeFrequency: 'yearly' as const,
      priority: 0.6,
    })),
    {
      url: `${BASE_URL}/holidays`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    ...STATIC_YEARS.map((year) => ({
      url: `${BASE_URL}/holidays/${year}`,
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    {
      // 会 302 到 /almanac/<今天>，但入口本身是稳定 URL，值得收录。
      url: `${BASE_URL}/almanac`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/horoscope`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    ...ZODIAC_SIGN_SLUGS.map((sign) => ({
      url: `${BASE_URL}/horoscope/${sign}`,
      lastModified,
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
    {
      url: `${BASE_URL}/calculator`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/pension`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/schedule`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/subjects`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/timetable`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      // 注意：**不要**把 `/scraping`（后台数据抓取页）放进 sitemap。
      // 它是 302 跳到 `/admin`，而 `/admin` 未登录时只渲染登录框——
      // 收进 sitemap 等于让搜索引擎把「后台登录页」当作 `/scraping` 的内容收录。
      url: `${BASE_URL}/contact`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/legal/terms`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/legal/privacy`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  return entries;
}
