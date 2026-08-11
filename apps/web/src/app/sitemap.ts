import type { MetadataRoute } from 'next';
import { ZODIAC_SIGN_SLUGS } from '@/lib/zodiac';
import { STATIC_YEARS } from '@/lib/years';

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
 */

const BASE_URL = process.env.SITE_URL ?? 'http://localhost:3000';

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
      url: `${BASE_URL}/about`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.5,
    },
  ];

  return entries;
}
