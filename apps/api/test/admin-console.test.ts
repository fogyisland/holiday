import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { DataStore } from '@holiday/db';
import { buildServer } from '../src/server.js';

/**
 * 后台「平台标配」能力。
 *
 * 覆盖用户管理（搜索/筛选/分页/重置密码/吊销会话）、
 * 会话管理（列出/强制下线/清理过期）与系统信息。
 */
describe('后台平台标配能力', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let db: DataStore;
  let dir: string;
  let adminCookie: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'admin-'));
    app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    db = (app as unknown as { db: DataStore }).db;

    const init = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: { username: 'root', email: 'root@example.com', password: 'rootpass123' },
    });
    expect(init.statusCode).toBe(201);
    adminCookie = String(init.headers['set-cookie']).split(';')[0];

    // 造几个用户
    for (const [name, email] of [
      ['alice', 'alice@example.com'],
      ['bob', 'bob@example.com'],
      ['carol', 'carol@example.com'],
    ] as const) {
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { username: name, email, password: 'userpass123' },
      });
    }
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const asAdmin = (method: string, url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: { cookie: adminCookie },
      ...(payload === undefined ? {} : { payload }),
    });

  it('用户列表支持搜索', async () => {
    const res = await asAdmin('GET', '/api/v1/admin/users?q=alice');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.total).toBe(1);
    expect(body.data.users[0].username).toBe('alice');
  });

  it('用户列表支持角色与状态筛选', async () => {
    const res = await asAdmin('GET', '/api/v1/admin/users?role=admin');
    const body = res.json();
    expect(body.data.users.length).toBeGreaterThanOrEqual(1);
    expect(body.data.users.every((u: { role: string }) => u.role === 'admin')).toBe(true);
  });

  it('用户列表支持分页并返回总数', async () => {
    const page1 = await asAdmin('GET', '/api/v1/admin/users?limit=2&offset=0');
    const page2 = await asAdmin('GET', '/api/v1/admin/users?limit=2&offset=2');
    const b1 = page1.json();
    const b2 = page2.json();
    expect(b1.data.users.length).toBe(2);
    expect(b1.data.total).toBe(b2.data.total);
    const ids1 = b1.data.users.map((u: { id: string }) => u.id);
    const ids2 = b2.data.users.map((u: { id: string }) => u.id);
    expect(ids1.filter((id: string) => ids2.includes(id))).toHaveLength(0);
  });

  it('非法分页参数被拒绝', async () => {
    const res = await asAdmin('GET', '/api/v1/admin/users?limit=99999');
    expect(res.statusCode).toBe(400);
  });

  it('会话管理能列出活跃会话', async () => {
    const res = await asAdmin('GET', '/api/v1/admin/sessions');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.sessions.length).toBeGreaterThan(0);
    // 展示的只是哈希前缀，不是令牌本身
    expect(body.data.sessions[0].id).toMatch(/^[0-9a-f]{12}$/);
  });

  it('能强制某个用户下线', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'alice', password: 'userpass123' },
    });
    const aliceCookie = String(login.headers['set-cookie']).split(';')[0];
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: aliceCookie } }))
        .statusCode,
    ).toBe(200);

    const alice = await db.getUserByLogin('alice');
    const revoke = await asAdmin('POST', '/api/v1/admin/sessions/revoke', {
      userId: alice!.id,
    });
    expect(revoke.statusCode).toBe(200);

    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: aliceCookie } }))
        .statusCode,
    ).toBe(401);
  });

  it('能按会话标识强制单个会话下线', async () => {
    // 用一个**只有一次登录**的账号：注册本身也会建会话，
    // 拿多人共用的账号会分不清删掉的是哪一个。
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'dave', email: 'dave@example.com', password: 'userpass123' },
    });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'dave', password: 'userpass123' },
    });
    const daveCookie = String(login.headers['set-cookie']).split(';')[0];
    const sessions = (await asAdmin('GET', '/api/v1/admin/sessions')).json().data.sessions as Array<{
      id: string;
      username: string | null;
    }>;
    const daveSessions = sessions.filter((s) => s.username === 'dave');
    expect(daveSessions.length).toBeGreaterThan(0);

    const revoke = await asAdmin('POST', '/api/v1/admin/sessions/revoke', {
      sessionId: daveSessions[0]!.id,
    });
    expect(revoke.statusCode).toBe(200);

    // 吊销的是「这个会话」，dave 可能还有别的会话在，所以只断言被删的那个没了
    const after = (await asAdmin('GET', '/api/v1/admin/sessions')).json().data.sessions as Array<{
      id: string;
    }>;
    expect(after.some((s) => s.id === daveSessions[0]!.id)).toBe(false);

    // 若 dave 只剩一个会话，它应当已经失效
    const remaining = after.filter((s) => s.username === 'dave');
    if (remaining.length === 0) {
      expect(
        (await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: daveCookie } }))
          .statusCode,
      ).toBe(401);
    }
  });

  it('能清理过期会话', async () => {
    const res = await asAdmin('POST', '/api/v1/admin/system/purge-sessions');
    expect(res.statusCode).toBe(200);
  });

  it('系统信息里不含任何密钥', async () => {
    const res = await asAdmin('GET', '/api/v1/admin/system-info');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.nodeVersion).toBeTruthy();
    expect(body.data.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(body.data.memory.rssMb).toBeGreaterThan(0);
    expect(body.data.limits.mcpRateLimit).toBe(30);
    // 密钥只允许出现「是否已配置」这种布尔值
    expect(typeof body.data.env.apiKeysConfigured).toBe('boolean');
    expect(JSON.stringify(body.data)).not.toMatch(/mysql:\/\/[^"']*:[^"']*@/);
  });

  it('后台接口对未认证请求关闭', async () => {
    for (const url of [
      '/api/v1/admin/users',
      '/api/v1/admin/sessions',
      '/api/v1/admin/system-info',
      '/api/v1/admin/audit-logs',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(401);
    }
  });

  it('审计日志支持按动作筛选与分页', async () => {
    const res = await asAdmin('GET', '/api/v1/admin/audit-logs?action=session.revoke&limit=10');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.logs.every((l: { action: string }) => l.action === 'session.revoke')).toBe(true);
    expect(body.data.total).toBeGreaterThan(0);
  });

  it('维护模式等新设置能存进数据库', async () => {
    const res = await asAdmin('POST', '/api/v1/admin/settings', {
      maintenanceMode: true,
      maintenanceNotice: '正在维护',
      footerNote: '京ICP备00000000号',
    });
    expect(res.statusCode).toBe(200);
    const saved = res.json().data.settings;
    expect(saved.maintenanceMode).toBe(true);
    expect(saved.maintenanceNotice).toBe('正在维护');
    expect(saved.footerNote).toBe('京ICP备00000000号');

    // 重新读一次，确认落库
    const reread = await asAdmin('GET', '/api/v1/admin/settings');
    expect(reread.json().data.settings.footerNote).toBe('京ICP备00000000号');
  });

  it('白名单写入非法主机名会被拒绝', async () => {
    const res = await asAdmin('POST', '/api/v1/admin/settings', {
      proxyAllowHosts: ['com'],
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toContain('com');
  });
});
