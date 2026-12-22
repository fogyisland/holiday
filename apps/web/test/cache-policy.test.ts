import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

const require = createRequire(import.meta.url);
const nextConfig = require('../next.config.js') as { headers?: () => Promise<HeaderRule[]> };

describe('HTML 页面缓存策略', () => {
  it('页面响应禁止被反向代理长期缓存，避免部署后继续返回旧 HTML', async () => {
    expect(nextConfig.headers).toBeTypeOf('function');
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);

    const rule = rules[0]!;
    const cacheHeader = rule.headers.find((header) => header.key.toLowerCase() === 'cache-control');
    expect(cacheHeader?.value).toContain('no-store');
    expect(cacheHeader?.value).toContain('no-cache');

    const matcher = new RegExp(`^${rule.source}$`);
    for (const path of ['/', '/init', '/admin', '/subjects', '/about', '/calendar/2026']) {
      expect(matcher.test(path), path).toBe(true);
    }
    for (const path of ['/_next/static/chunks/app.js', '/api/v1/system/status', '/favicon.ico', '/robots.txt']) {
      expect(matcher.test(path), path).toBe(false);
    }
  });
});
