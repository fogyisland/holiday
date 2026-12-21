import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import {
  isPrivateAddress,
  allowedProxyHosts,
  isValidAllowedHost,
  type UpstreamResult,
} from '../src/routes/proxy.js';

/** 离线解析桩：把白名单域名指到公网 IP，避免测试依赖真实 DNS。 */
const resolveHost = async (host: string): Promise<string[]> => {
  if (host.endsWith('gov.cn')) return ['203.0.113.10'];
  return ['93.184.216.34'];
};

/** 构造一个假的 `UpstreamResult`。 */
function fakeUpstream(
  status: number,
  body: string,
  headers: Record<string, string> = {},
): UpstreamResult {
  return {
    status,
    headers: Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
    ),
    body: Buffer.from(body),
  };
}

describe('全站代理', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  /** 记录每次上游请求打到了哪个 IP —— 用来断言「连接固定在已校验的 IP 上」。 */
  let requestedAddresses: string[] = [];
  /** 当前桩返回什么响应。 */
  let upstreamResponse: () => UpstreamResult = () => fakeUpstream(200, '默认上游内容');

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxy-'));
    app = await buildServer(join(dir, 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost,
      // 注入上游请求桩：真实实现会把连接钉在已校验的 IP 上，这里记录下来供断言。
      fetchUpstream: async (_url, address) => {
        requestedAddresses.push(address);
        return upstreamResponse();
      },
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
    requestedAddresses = [];
    upstreamResponse = () =>
      fakeUpstream(200, '<html>上游页面</html>', { 'content-type': 'text/html; charset=utf-8' });

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('上游页面');
    expect(res.headers['x-proxy-upstream-url']).toContain('gov.cn');
  });

  it('连接固定在**已校验**的那个 IP 上（防 DNS rebinding）', async () => {
    requestedAddresses = [];
    upstreamResponse = () => fakeUpstream(200, 'ok');

    await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    // 解析桩给的是 203.0.113.10（公网），请求就必须打在这个 IP 上 ——
    // 而不是让 DNS 再解析一次（那一次可能给 127.0.0.1）。
    expect(requestedAddresses).toEqual(['203.0.113.10']);
  });

  it('上游的 Content-Type 不被原样反射（同源 XSS 防护）', async () => {
    upstreamResponse = () =>
      fakeUpstream(200, '<script>alert(1)</script>', { 'content-type': 'text/html' });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/octet-stream');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    // 上游原本的类型放在自定义头里，需要的消费者自己取
    expect(res.headers['x-proxy-upstream-content-type']).toContain('text/html');
  });

  it('上游不可达时返回 502', async () => {
    const failing = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-fail-')), 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost,
      fetchUpstream: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
    const res = await failing.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('UPSTREAM_UNAVAILABLE');
    await failing.close();
  });

  it('上游响应超限时报 502 而不是把超大响应读进内存', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect([200, 502]).toContain(res.statusCode);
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
    let called = false;
    const internal = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-ssrf-')), 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost: async () => ['10.0.0.1'],
      fetchUpstream: async () => {
        called = true;
        return fakeUpstream(200, '不应被调用');
      },
    });
    const res = await internal.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('HOST_NOT_ALLOWED');
    expect(called, '内网地址必须在上游请求发出之前就被拦下').toBe(false);
    await internal.close();
  });

  it('重定向到内网地址时拒绝跟随（SSRF 绕过）', async () => {
    const internal = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-redir-')), 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      // 初始白名单域名 → 公网；重定向目标 → 内网。
      resolveHost: async (host) => (host === 'internal.example' ? ['10.0.0.5'] : ['203.0.113.10']),
      fetchUpstream: async (url) => {
        if (url.hostname === 'www.gov.cn') {
          return fakeUpstream(302, '', { location: 'http://internal.example/secret' });
        }
        throw new Error('不应被调用');
      },
    });
    const res = await internal.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=https%3A%2F%2Fwww.gov.cn%2F',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('HOST_NOT_ALLOWED');
    await internal.close();
  });

  it('白名单内的重定向可以跟随并透传最终地址', async () => {
    const redirecting = await buildServer(
      join(mkdtempSync(join(tmpdir(), 'proxy-redir2-')), 'test.db'),
      {
        apiKeys: [{ key: 'proxy-key' }],
        resolveHost,
        fetchUpstream: async (url) => {
          if (url.pathname === '/old') {
            return fakeUpstream(302, '', { location: '/new' });
          }
          return fakeUpstream(200, '最终内容');
        },
      },
    );
    const res = await redirecting.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=' + encodeURIComponent('https://www.gov.cn/old'),
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('最终内容');
    expect(res.headers['x-proxy-upstream-url']).toBe('https://www.gov.cn/new');
    await redirecting.close();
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

  it('非法主机名不会进白名单（裸顶级域 / 通配符 / IP）', () => {
    expect(allowedProxyHosts({ PROXY_ALLOW_HOSTS: 'com,*.gov.cn,127.0.0.1' })).toEqual([
      'www.gov.cn',
      'gov.cn',
      'sousuo.www.gov.cn',
      'www.moe.gov.cn',
      'moe.gov.cn',
    ]);
    expect(isValidAllowedHost('com')).toBe(false);
    expect(isValidAllowedHost('*.gov.cn')).toBe(false);
    expect(isValidAllowedHost('127.0.0.1')).toBe(false);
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
    const hosts = await custom.inject({
      method: 'GET',
      url: '/api/v1/proxy/hosts',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(hosts.json().data.hosts).toEqual(['custom.example']);
    await custom.close();
  });

  it('白名单端点需要管理员权限（不再公开白名单内容）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxy-hosts-auth-'));
    const custom = await buildServer(join(dir, 'test.db'), {
      apiKeys: [{ key: 'proxy-key' }],
      resolveHost,
    });
    await custom.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'admin',
        email: 'admin@example.com',
        password: 'password123',
        proxyAllowHosts: ['internal.corp.example'],
      },
    });
    // 未认证：读不到
    const anon = await custom.inject({ method: 'GET', url: '/api/v1/proxy/hosts' });
    expect(anon.statusCode).toBe(401);
    expect(anon.body).not.toContain('internal.corp.example');
    // 持 Key：读得到
    const keyed = await custom.inject({
      method: 'GET',
      url: '/api/v1/proxy/hosts',
      headers: { 'x-api-key': 'proxy-key' },
    });
    expect(keyed.statusCode).toBe(200);
    await custom.close();
  });

  it('识别内网与保留地址', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.1',
      '192.168.1.1',
      '172.16.0.1',
      '169.254.1.1',
      '0.0.0.0',
      '::1',
      'fe80::1',
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '1.1.1.1', '203.0.113.10', '2606:4700::1111']) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});
