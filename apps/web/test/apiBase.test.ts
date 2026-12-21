import { describe, it, expect } from 'vitest';
import { resolveApiBaseUrl, DEFAULT_API_PORT } from '@/lib/apiBase';

/**
 * API 基址的**运行期**推导。
 *
 * 这是 P0-1 的回归防线：过去 `API_BASE_URL` 被 next.config.js 的 `env` 段
 * 在构建期内联，于是「运行时换端口部署」会让所有取数页静默 404。
 * 现在它必须从运行期环境变量推导。
 */
describe('resolveApiBaseUrl', () => {
  it('显式配置的 API_BASE_URL 优先，且去掉结尾斜杠', () => {
    expect(resolveApiBaseUrl({ API_BASE_URL: 'https://api.example.com/' })).toBe(
      'https://api.example.com',
    );
    expect(resolveApiBaseUrl({ API_BASE_URL: '  https://api.example.com//  ' })).toBe(
      'https://api.example.com',
    );
  });

  it('没有 API_BASE_URL 时按运行期的 PORT 推导', () => {
    expect(resolveApiBaseUrl({ PORT: '8080' })).toBe('http://127.0.0.1:8080');
  });

  it('HOST 为 0.0.0.0 时换成能真正连上的回环地址', () => {
    expect(resolveApiBaseUrl({ PORT: '8080', HOST: '0.0.0.0' })).toBe('http://127.0.0.1:8080');
    expect(resolveApiBaseUrl({ PORT: '8080', HOST: '::' })).toBe('http://127.0.0.1:8080');
  });

  it('HOST 是具体主机名时按它拼', () => {
    expect(resolveApiBaseUrl({ PORT: '3856', HOST: '10.0.0.5' })).toBe('http://10.0.0.5:3856');
  });

  it('什么都不配时退回默认端口', () => {
    expect(resolveApiBaseUrl({})).toBe(`http://127.0.0.1:${DEFAULT_API_PORT}`);
  });

  it('端口变化后基址跟着变——这正是过去构建期内联做不到的事', () => {
    const buildTime = resolveApiBaseUrl({ PORT: '3856' });
    const runTime = resolveApiBaseUrl({ PORT: '8080' });
    expect(buildTime).not.toBe(runTime);
    expect(runTime).toContain('8080');
  });
});
