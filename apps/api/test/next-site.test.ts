import { describe, it, expect } from 'vitest';
import { shouldDelegateToNext } from '../src/lib/nextSite.js';

/**
 * 站点与 API 同进程托管时的路由分流规则。
 *
 * 这条规则一旦破掉就是线上挂起：`/api/...` 被转交给站点后，站点里的
 * `/api/v1/[...path]` 代理又会把请求转回 API，无限循环。
 */
describe('shouldDelegateToNext', () => {
  it('普通页面路径转交站点', () => {
    expect(shouldDelegateToNext('/')).toBe(true);
    expect(shouldDelegateToNext('/calendar/2026/10')).toBe(true);
    expect(shouldDelegateToNext('/pension')).toBe(true);
    expect(shouldDelegateToNext('/_next/static/chunks/main.js')).toBe(true);
  });

  it('API 虚拟目录不转交', () => {
    expect(shouldDelegateToNext('/api/v1/days')).toBe(false);
    expect(shouldDelegateToNext('/api/v1/calendar/day?date=2026-10-01')).toBe(false);
    expect(shouldDelegateToNext('/api/')).toBe(false);
  });
});
