import { describe, it, expect, beforeAll, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { isPrivateAddress, allowedProxyHosts } from '../src/routes/proxy.js';

/** 离线解析桩：把白名单域名指到公网 IP，避免测试依赖真实 DNS。 */
const resolveHost = async (host: string): Promise<string[]> => {
  if (host.endsWith('gov.cn')) return ['203.0.113.10'];
  return ['93.184.216.34'];
};

describe('全站代理', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxy-'));
    app = await buildServer(join(dir, 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost,
    });
  });

  it('没带 Key 时拒绝', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
    });
    expect(res.statusCode).toBe(401);
  });

  it('带 Key 且主机在白名单内时转发上游内容', async () => {
    // 打桩上游：测试不该依赖网络——真去抓 gov.cn 会让 CI 时快时慢。
    const upstream = vi.fn(
      async () =>
        new Response('<html>上游页面</html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
    );
    vi.stubGlobal('fetch', upstream);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('上游页面');
    expect(res.headers['x-proxy-upstream-url']).toContain('gov.cn');
    vi.unstubAllGlobals();
  });

  it('上游不可达时返回 502', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }),
    );
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('UPSTREAM_UNAVAILABLE');
    vi.unstubAllGlobals();
  });

  it('白名单之外的主机被拒绝', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fexample.com%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('HOST_NOT_ALLOWED');
  });

  it('域名解析到内网地址时拒绝（SSRF 拦截）', async () => {
    const internal = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-ssrf-')), 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost: async () => ['10.0.0.1'],
    });
    const upstream = vi.fn(async () => new Response('不应被调用', { status: 200 }));
    vi.stubGlobal('fetch', upstream);
    const res = await internal.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('HOST_NOT_ALLOWED');
    expect(upstream).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    await internal.close();
  });

  it('重定向到内网地址时拒绝跟随（SSRF 绕过）', async () => {
    const internal = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-redir-')), 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      // 初始白名单域名 → 公网；重定向目标 → 内网。
      resolveHost: async (host) => (host === 'internal.example' ? ['10.0.0.5'] : ['203.0.113.10']),
    });
    const upstream = vi.fn(async (url: string | URL) => {
      if (String(url).includes('www.gov.cn')) {
        return new Response(null, { status: 302, headers: { location: 'http://internal.example/secret' } });
      }
      return new Response('不应被调用', { status: 200 });
    });
    vi.stubGlobal('fetch', upstream);
    const res = await internal.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('HOST_NOT_ALLOWED');
    // 只允许发起第一次请求，第二跳（内网）绝不能发出。
    expect(upstream).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    await internal.close();
  });

  it('白名单内的重定向可以跟随并透传最终地址', async () => {
    const upstream = vi.fn(async (url: string | URL) => {
      if (String(url) === 'https://www.gov.cn/old') {
        return new Response(null, { status: 302, headers: { location: '/new' } });
      }
      return new Response('最终内容', { status: 200 });
    });
    vi.stubGlobal('fetch', upstream);
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=' + encodeURIComponent('https://www.gov.cn/old'),
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('最终内容');
    expect(res.headers['x-proxy-upstream-url']).toBe('https://www.gov.cn/new');
    vi.unstubAllGlobals();
  });

  it('非 http 协议被拒绝', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=file%3A%2F%2F%2Fetc%2Fpasswd',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('缺少 url 参数返回 400', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('代理的白名单与内网判定', () => {
  it('默认白名单是政府与教育域名', () => {
    const hosts = allowedProxyHosts({});
    expect(hosts).toContain('www.gov.cn');
    expect(hosts).toContain('www.moe.gov.cn');
  });

  it('可以用环境变量扩充白名单', () => {
    const hosts = allowedProxyHosts({ PROXY_ALLOW_HOSTS: 'a.example.com, b.example.com' });
    expect(hosts).toEqual(['a.example.com', 'b.example.com']);
  });

  it('未配置环境变量时使用系统设置里的白名单', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxy-hosts-'));
    const dbPath = join(dir, 'test.db');
    const custom = await buildServer(dbPath, {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost,
    });
    // 通过初始化接口把白名单改成 custom.example
    const init = await custom.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'admin',
        email: 'admin@example.com',
        password: 'password123',
        proxyAllowHosts: ['custom.example'],
      },
    });
    expect(init.statusCode).toBe(201);
    const hosts = await custom.inject({ method: 'GET', url: '/api/v1/proxy/hosts' });
    expect(hosts.json().data.hosts).toEqual(['custom.example']);
    await custom.close();
  });

  it('识别内网与保留地址', () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '192.168.1.1', '172.16.0.1', '169.254.1.1', '0.0.0.0', '::1', 'fe80::1']) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '1.1.1.1', '203.0.113.10', '2606:4700::1111']) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});
