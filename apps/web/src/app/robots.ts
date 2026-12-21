import type { MetadataRoute } from 'next';
import { DEFAULT_PORT } from '@holiday/shared/port';

/**
 * robots.txt。全站放行——没有后台、没有登录态，不存在需要藏起来的路径。
 *
 * 唯一 disallow 的是 Next.js 的内部资源目录 `/_next/`：那里是构建产物
 * （chunk、静态资源），抓了既没有内容价值，又会白白消耗爬虫配额。
 */

const BASE_URL = process.env.SITE_URL ?? `http://localhost:${DEFAULT_PORT}`;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: '/_next/',
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
