import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerResponse } from 'node:http';
import Fastify from 'fastify';
import type { DataStore } from '@holiday/db';
import { buildServer } from '../src/server.js';
import healthRoutes from '../src/routes/health.js';
import { installGracefulShutdown, type SignalTarget } from '../src/lib/shutdown.js';
import { applySecurityHeadersToRaw } from '../src/lib/securityHeaders.js';

describe('健康检查：存活与就绪分开', () => {
  it('存活探针不碰数据库', async () => {
    const app = Fastify();
    let dbTouched = false;
    await app.register(healthRoutes, {
      db: {
        getSystemSettings: async () => {
          dbTouched = true;
          return {};
        },
      } as unknown as DataStore,
    });
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
    expect(dbTouched, '存活探针不该查库').toBe(false);
    await app.close();
  });

  it('就绪探针正常时 200 且带 latencyMs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ready-'));
    const app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    const res = await app.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ready');
    expect(body.database).toBe('ok');
    expect(typeof body.latencyMs).toBe('number');
    await app.close();
  });

  it('数据库挂了就绪探针返回 503', async () => {
    const app = Fastify();
    await app.register(healthRoutes, {
      db: {
        getSystemSettings: async () => {
          throw new Error('数据库连接失败');
        },
      } as unknown as DataStore,
    });
    const res = await app.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('NOT_READY');
    // 就绪探针挂了，存活探针仍应返回 200（进程本身没死）
    const live = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(live.statusCode).toBe(200);
    await app.close();
  });
});

describe('优雅停机', () => {
  it('收到 SIGTERM 后先 close 再 exit(0)', async () => {
    const handlers = new Map<string, () => void>();
    let exitCode: number | null = null;
    let closeCalls = 0;
    const fakeApp = {
      log: { info: () => undefined, error: () => undefined },
      close: async () => {
        closeCalls += 1;
      },
    } as unknown as Parameters<typeof installGracefulShutdown>[0];
    const fakeProc: SignalTarget = {
      once: (event, listener) => {
        handlers.set(event, listener);
      },
      exit: (code) => {
        exitCode = code;
      },
    };

    installGracefulShutdown(fakeApp, fakeProc);
    expect(handlers.has('SIGTERM')).toBe(true);
    expect(handlers.has('SIGINT')).toBe(true);

    handlers.get('SIGTERM')!();
    await new Promise((resolve) => setImmediate(resolve));
    expect(closeCalls).toBe(1);
    expect(exitCode).toBe(0);

    // 重复信号不该让 close 再跑一遍
    handlers.get('SIGINT')!();
    await new Promise((resolve) => setImmediate(resolve));
    expect(closeCalls).toBe(1);
  });
});

describe('安全响应头', () => {
  it('API 响应带齐基本安全头', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sec-'));
    const app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(String(res.headers['referrer-policy'])).toContain('strict-origin-when-cross-origin');
    expect(String(res.headers['content-security-policy'])).toContain("default-src 'self'");
    expect(String(res.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
    // 明文 HTTP 下不设 HSTS
    expect(res.headers['strict-transport-security']).toBeUndefined();
    await app.close();
  });

  it('raw 响应（站点页面）也套上安全头，且 HTTPS 时带 HSTS', () => {
    const makeRes = () => {
      const headers = new Map<string, string>();
      return {
        headers,
        hasHeader: (name: string) => headers.has(name),
        setHeader: (name: string, value: string) => {
          headers.set(name, value);
        },
      };
    };
    const plain = makeRes();
    applySecurityHeadersToRaw(plain as unknown as ServerResponse, false);
    expect(plain.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(plain.headers.has('Strict-Transport-Security')).toBe(false);

    const tls = makeRes();
    applySecurityHeadersToRaw(tls as unknown as ServerResponse, true);
    expect(tls.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
  });
});

describe('保存记录配额', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let db: DataStore;
  let cookie: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'quota-'));
    app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    db = (app as unknown as { db: DataStore }).db;
    const init = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: { username: 'root', email: 'root@example.com', password: 'rootpass123' },
    });
    expect(init.statusCode).toBe(201);
    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'quota', email: 'quota@example.com', password: 'quotapass123' },
    });
    expect(reg.statusCode).toBe(201);
    cookie = String(reg.headers['set-cookie']).split(';')[0];
  });

  it('单条记录过大时返回 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/me/records',
      headers: { cookie },
      payload: {
        kind: 'pay',
        title: '超大记录',
        input: { big: 'x'.repeat(40 * 1024) },
        result: {},
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toContain('过大');
  });

  it('每用户条数达到上限后返回 409', async () => {
    const user = await db.getUserByLogin('quota');
    expect(user).not.toBeNull();
    for (let i = 0; i < 200; i++) {
      await db.createUserRecord({
        id: `quota-${i}`,
        userId: user!.id,
        kind: 'pay',
        title: `记录 ${i}`,
        inputJson: '{}',
        resultJson: '{}',
      });
    }
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/me/records',
      headers: { cookie },
      payload: { kind: 'pay', title: '第 201 条', input: {}, result: {} },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('RECORD_LIMIT_REACHED');
  });
});

describe('密码策略与登录退避', () => {
  it('初始化与注册都要求至少 8 位密码', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pwdpolicy-'));
    const app = await buildServer(join(dir, 'test.db'), { useSqlite: true });

    const shortInit = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: { username: 'admin', email: 'admin@example.com', password: '1234567' },
    });
    expect(shortInit.statusCode).toBe(400);

    const okInit = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: { username: 'admin', email: 'admin@example.com', password: 'adminpass1' },
    });
    expect(okInit.statusCode).toBe(201);

    const shortReg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'bob', email: 'bob@example.com', password: '1234567' },
    });
    expect(shortReg.statusCode).toBe(400);

    const okReg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'bob', email: 'bob@example.com', password: 'bobpass12' },
    });
    expect(okReg.statusCode).toBe(201);
    await app.close();
  });

  it('同一账号连续失败 5 次后进入退避（返回 429）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lockout-'));
    const app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: { username: 'admin', email: 'admin@example.com', password: 'adminpass1' },
    });

    for (let i = 0; i < 5; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: 'wrongpass' },
      });
      expect(res.statusCode).toBe(401);
    }

    // 第 6 次即使密码正确也被退避挡住
    const blocked = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'adminpass1' },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('TOO_MANY_ATTEMPTS');
    expect(blocked.headers['retry-after']).toBeTruthy();

    // 另一个账号不受影响（不存在的账号同样不会被退避挡住）
    const other = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'someone-else', password: 'whatever123' },
    });
    expect(other.statusCode).toBe(401);
    await app.close();
  });

  it('登录成功后失败计数清零', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lockout-reset-'));
    const app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: { username: 'admin', email: 'admin@example.com', password: 'adminpass1' },
    });
    // 失败 4 次后成功登录
    for (let i = 0; i < 4; i++) {
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: 'wrongpass' },
      });
    }
    const ok = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'adminpass1' },
    });
    expect(ok.statusCode).toBe(200);

    // 清零后再失败 4 次不应被锁（若没清零，第 9 次就会触发）
    for (let i = 0; i < 4; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { login: 'admin', password: 'wrongpass' },
      });
      expect(res.statusCode).toBe(401);
    }
    const stillOk = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'adminpass1' },
    });
    expect(stillOk.statusCode).toBe(200);
    await app.close();
  });
});
