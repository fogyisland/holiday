import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DataStore } from '@holiday/db';
import { buildServer } from '../src/server.js';
import { classifyRateLimit } from '../src/server.js';
import { isValidAllowedHost } from '../src/routes/proxy.js';
import { hashPassword, verifyPassword, dummyVerify } from '../src/lib/security.js';

/**
 * 第 2 批安全加固的回归防线。
 *
 * 覆盖四件事：
 * 1. `/mcp` 单独限流（不再与站点页面共用一个桶）；
 * 2. 代理白名单只接受完整域名，且**精确匹配**（不做后缀匹配）；
 * 3. 数据库连通性测试只连「服务端已配置」的那个库；
 * 4. 密码哈希是异步的 —— 不会再把事件循环堵死。
 */
describe('剩余安全项', () => {
  it('并发初始化只会创建一个管理员', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'race-')), 'test.db'), {
      useSqlite: true,
    });
    const mk = (username: string, email: string) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/system/init',
        payload: { username, email, password: 'racepass123' },
      });
    const results = await Promise.all([
      mk('admin_a', 'a@example.com'),
      mk('admin_b', 'b@example.com'),
      mk('admin_c', 'c@example.com'),
    ]);
    const created = results.filter((r) => r.statusCode === 201);
    const conflicts = results.filter((r) => r.statusCode === 409);
    expect(created.length, '只能有一个请求初始化成功').toBe(1);
    expect(conflicts.length).toBe(results.length - 1);

    const db = (app as unknown as { db: DataStore }).db;
    const admins = await db.listUsers(50);
    expect(admins.filter((u) => u.role === 'admin').length).toBe(1);
    await app.close();
  });

  it('/api（无斜杠）归入 API 限流桶，而不是站点桶', () => {
    expect(classifyRateLimit('/api')).toBe('api');
    expect(classifyRateLimit('/api/v1/days')).toBe('api');
  });

  it('X-Request-Id 只接受形状合法的值', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'rid-')), 'test.db'), {
      useSqlite: true,
    });
    const good = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { 'x-request-id': 'abc-123' },
    });
    expect(good.headers['x-request-id']).toBe('abc-123');

    // 带换行 / 超长 / 非法字符 → 忽略客户端的值，自己生成
    const bad = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { 'x-request-id': 'x'.repeat(200) },
    });
    expect(bad.headers['x-request-id']).not.toBe('x'.repeat(200));
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    await app.close();
  });

  it('启动时会清理过期会话', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'purge-'));
    const dbPath = join(dir, 'test.db');
    const first = await buildServer(dbPath, { useSqlite: true });
    const db = (first as unknown as { db: DataStore }).db;
    const user = await db.createUser({
      id: 'purge-user',
      username: 'purge',
      email: 'purge@example.com',
      passwordHash: 'x:y',
      role: 'admin',
      status: 'active',
    });
    // 一个已过期、一个还没过期
    await db.createSession('expired-token', user.id, '2000-01-01T00:00:00.000Z');
    await db.createSession('live-token', user.id, new Date(Date.now() + 3600_000).toISOString());
    expect(await db.getSession('expired-token')).not.toBeNull();
    await first.close();

    // 重启 → 启动清理
    const second = await buildServer(dbPath, { useSqlite: true });
    const db2 = (second as unknown as { db: DataStore }).db;
    expect(await db2.getSession('expired-token')).toBeNull();
    expect(await db2.getSession('live-token')).not.toBeNull();
    await second.close();
  });

  it('未初始化时静态资源不查库（不会拖垮数据库连接池）', async () => {
    // 门禁里 `isStaticAsset` 必须**先判**：`/_next/**` 这类请求本来与初始化状态无关，
    // 每个都先 await 一次 isInitialized()（两次数据库往返）就足以把连接池打满。
    const dir = mkdtempSync(join(tmpdir(), 'gate-static-'));
    const webDir = join(dir, 'web');
    mkdirSync(join(webDir, '.next'), { recursive: true });
    writeFileSync(join(webDir, '.next', 'BUILD_ID'), 'test-build');

    const app = await buildServer(join(dir, 'gate.db'), {
      apiKeys: [],
      webAppDir: webDir,
    });
    // 站点构建产物是假的，Next 挂不上 → 请求会 404；
    // 但**不能**是 302 到 /init（那说明静态资源被门禁拦了）。
    const res = await app.inject({ method: 'GET', url: '/_next/static/chunks/main.js' });
    expect(res.headers.location).toBeUndefined();
    await app.close();
  });
});

describe('限流分桶', () => {
  it('/mcp 单独成一桶，不与站点页面共用', () => {
    expect(classifyRateLimit('/mcp')).toBe('mcp');
    expect(classifyRateLimit('/mcp?sessionId=1')).toBe('mcp');
    expect(classifyRateLimit('/api/v1/days')).toBe('api');
    expect(classifyRateLimit('/')).toBe('site');
    expect(classifyRateLimit('/calendar/2026')).toBe('site');
    // 名字相近但不是 MCP 路由的路径不能被误判
    expect(classifyRateLimit('/mcpxyz')).toBe('site');
  });

  it('MCP 桶的限流额度比页面严格', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'rl-')), 'test.db'));
    const mcp = await app.inject({ method: 'GET', url: '/mcp', headers: { accept: 'text/event-stream' } });
    const page = await app.inject({ method: 'GET', url: '/api/v1/health' });
    const mcpLimit = Number(mcp.headers['x-ratelimit-limit']);
    const apiLimit = Number(page.headers['x-ratelimit-limit']);
    expect(mcpLimit).toBeGreaterThan(0);
    expect(mcpLimit).toBeLessThan(apiLimit);
    await app.close();
  });
});

describe('代理白名单', () => {
  it('只接受完整域名', () => {
    for (const good of ['www.gov.cn', 'sousuo.www.gov.cn', 'a.b.example.co.uk', 'xn--p1ai.xn--p1ai']) {
      expect(isValidAllowedHost(good), good).toBe(true);
    }
    for (const bad of [
      'com',              // 裸顶级域：后缀匹配会放行全世界的 .com
      '*.gov.cn',         // 通配符
      'www.gov.cn:8080',  // 带端口
      '127.0.0.1',        // IP 字面量
      'localhost',
      'www gov cn',
      '',
    ]) {
      expect(isValidAllowedHost(bad), bad).toBe(false);
    }
  });

  it('白名单外的子域不再因为后缀匹配而被放行', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-exact-')), 'test.db'), {
      apiKeys: [{ key: 'k' }],
      resolveHost: async () => ['203.0.113.10'],
    });
    // `evil.gov.cn` 以 `.gov.cn` 结尾，过去会被放行；现在必须精确匹配。
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=' + encodeURIComponent('https://evil.gov.cn/'),
      headers: { 'x-api-key': 'k' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('HOST_NOT_ALLOWED');
    await app.close();
  });

  it('精确列出的主机仍然可用', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'proxy-exact2-')), 'test.db'), {
      apiKeys: [{ key: 'k' }],
      resolveHost: async () => ['203.0.113.10'],
      // 注入上游桩：这一步只验证「白名单判定通过、请求确实发出去了」，
      // 不该让测试依赖真实网络。
      fetchUpstream: async () => ({
        status: 200,
        headers: { 'content-type': 'text/html' },
        body: Buffer.from('桩内容'),
      }),
    });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/proxy?url=' + encodeURIComponent('https://www.gov.cn/'),
      headers: { 'x-api-key': 'k' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('桩内容');
    await app.close();
  });
});

describe('数据库连通性测试', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer(join(mkdtempSync(join(tmpdir(), 'testdb-')), 'test.db'), {
      useSqlite: true,
    });
  });

  it('不接受请求指定的目标主机', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/system/test-db',
      payload: { host: '192.168.1.1', port: 3306, user: 'root', password: 'x', database: 'holiday' },
    });
    // 未配置 MySQL → 明确告知，而不是去连请求指定的内网地址
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('MYSQL_NOT_CONFIGURED');
    expect(res.body).not.toContain('192.168.1.1');
  });

  it('请求里的主机参数不会出现在任何响应里', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/system/test-db',
      payload: { host: '10.0.0.5', port: 3306, user: 'root', password: 'secret' },
    });
    expect(res.body).not.toContain('10.0.0.5');
    expect(res.body).not.toContain('secret');
  });
});

describe('重计算端点的 CPU 预算', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer(join(mkdtempSync(join(tmpdir(), 'cpu-')), 'test.db'));
  });

  it('每班的周课时科目数量有上限', async () => {
    const weeklyHours: Record<string, number> = {};
    for (let i = 0; i < 5000; i++) weeklyHours[`科目${i}`] = 1;
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/timetable/generate',
      payload: {
        startDate: '2026-09-01',
        endDate: '2026-09-30',
        weekdays: [1, 2, 3, 4, 5],
        periodsPerDay: 6,
        classes: [{ id: 'c1', name: '高一1班', grade: 1, weeklyHours }],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_BODY');
  });

  it('班级数量有上限', async () => {
    const classes = Array.from({ length: 200 }, (_, i) => ({
      id: `c${i}`,
      name: `班${i}`,
      grade: 1,
      weeklyHours: { 语文: 5 },
    }));
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/timetable/generate',
      payload: {
        startDate: '2026-09-01',
        endDate: '2026-09-30',
        weekdays: [1, 2, 3, 4, 5],
        periodsPerDay: 6,
        classes,
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('学期跨度有上限', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/timetable/generate',
      payload: {
        startDate: '2026-09-01',
        endDate: '2027-09-30',
        weekdays: [1, 2, 3, 4, 5],
        periodsPerDay: 6,
        classes: [{ id: 'c1', name: '高一1班', grade: 1, weeklyHours: { 语文: 5 } }],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_RANGE');
  });

  it('单个需求的班次数量有上限', async () => {
    const needs: Record<string, number> = {};
    for (let i = 0; i < 200; i++) needs[`班次${i}`] = 1;
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/schedule/month',
      payload: {
        month: '2026-10',
        staff: [{ id: 's1', name: '张三' }],
        shifts: [{ id: 'd', name: '白班', start: '09:00', end: '18:00' }],
        requirements: [{ date: '2026-10-01', needs }],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_BODY');
  });

  it('正常规模的排课仍然可用', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/timetable/generate',
      payload: {
        startDate: '2026-09-01',
        endDate: '2026-09-30',
        weekdays: [1, 2, 3, 4, 5],
        periodsPerDay: 6,
        classes: [{ id: 'c1', name: '高一1班', grade: 1, weeklyHours: { 语文: 5, 数学: 5, 英语: 5 } }],
        teachers: [{ id: 't1', name: '李四', subjects: ['语文'] }],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.grid).toBeDefined();
  });
});

describe('密码哈希不阻塞事件循环', () => {
  it('哈希进行中，定时器仍能按时触发', async () => {
    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
    }, 5);
    // 4 个并发哈希：同步实现会把这段时间整个占住（定时器一次都不会响）。
    await Promise.all([
      hashPassword('pass-a'),
      hashPassword('pass-b'),
      hashPassword('pass-c'),
      hashPassword('pass-d'),
    ]);
    clearInterval(timer);
    expect(ticks, '事件循环被同步哈希堵死了').toBeGreaterThan(0);
  });

  it('哈希与校验仍然正确', async () => {
    const stored = await hashPassword('correct horse');
    expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(await verifyPassword('correct horse', stored)).toBe(true);
    expect(await verifyPassword('wrong horse', stored)).toBe(false);
    expect(await verifyPassword('x', 'malformed')).toBe(false);
  });

  it('陪跑哈希用于消除用户枚举的时间差', async () => {
    const started = Date.now();
    await dummyVerify('anything');
    // 陪跑必须真的花掉 scrypt 的时间，否则起不到抹平时间差的作用
    expect(Date.now() - started).toBeGreaterThan(5);
  });
});
