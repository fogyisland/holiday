import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { createInitState, readEnvFileValue, writeEnvFileValue } from '../src/lib/initState.js';
import { initGateRedirect } from '../src/lib/nextSite.js';
import { buildServer } from '../src/server.js';

describe('readEnvFileValue / writeEnvFileValue', () => {
  it('reads a key and ignores comments', () => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    const file = join(dir, '.env');
    writeFileSync(file, '# is_initialized=true\nDB_BACKEND=sqlite\nis_initialized=false\n');
    expect(readEnvFileValue(file, 'is_initialized')).toBe('false');
    expect(readEnvFileValue(file, 'DB_BACKEND')).toBe('sqlite');
    expect(readEnvFileValue(file, 'MISSING')).toBeNull();
    rmSync(dir, { recursive: true, force: true });
  });

  it('updates an existing key in place and preserves other lines', () => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    const file = join(dir, '.env');
    writeFileSync(file, 'MYSQL_URL=mysql://x\nis_initialized=false\nDB_BACKEND=mysql\n');
    writeEnvFileValue(file, 'is_initialized', 'true');
    const content = readFileSync(file, 'utf8');
    expect(content).toContain('MYSQL_URL=mysql://x');
    expect(content).toContain('DB_BACKEND=mysql');
    expect(content).toContain('is_initialized=true');
    expect(content).not.toContain('is_initialized=false');
    rmSync(dir, { recursive: true, force: true });
  });

  it('appends the key when missing and creates the file when absent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    const file = join(dir, '.env');
    writeEnvFileValue(file, 'is_initialized', 'true');
    expect(readEnvFileValue(file, 'is_initialized')).toBe('true');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('createInitState', () => {
  it('reads the flag from .env and reports initialized', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    const file = join(dir, '.env');
    writeFileSync(file, 'is_initialized=true\n');
    const state = createInitState({
      envFile: file,
      isDatabaseInitialized: async () => false,
    });
    expect(await state.isInitialized()).toBe(true);
    rmSync(dir, { recursive: true, force: true });
  });

  it('falls back to the database and writes the flag on markInitialized', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    const file = join(dir, '.env');
    writeFileSync(file, 'DB_BACKEND=sqlite\n');
    const state = createInitState({
      envFile: file,
      isDatabaseInitialized: async () => false,
    });
    expect(await state.isInitialized()).toBe(false);
    state.markInitialized();
    expect(await state.isInitialized()).toBe(true);
    expect(readEnvFileValue(file, 'is_initialized')).toBe('true');
    expect(readEnvFileValue(file, 'DB_BACKEND')).toBe('sqlite');
    rmSync(dir, { recursive: true, force: true });
  });

  it('does not write to disk when envFile is null (test isolation)', async () => {
    const state = createInitState({
      envFile: null,
      isDatabaseInitialized: async () => false,
    });
    expect(await state.isInitialized()).toBe(false);
    state.markInitialized();
    expect(await state.isInitialized()).toBe(true);
  });
});

describe('initGateRedirect', () => {
  it('redirects every page to /init while not initialized', () => {
    expect(initGateRedirect('/', false)).toBe('/init');
    expect(initGateRedirect('/calendar', false)).toBe('/init');
    expect(initGateRedirect('/holidays/2026', false)).toBe('/init');
    expect(initGateRedirect('/init', false)).toBeNull();
  });

  it('locks /init and redirects to / after initialization', () => {
    expect(initGateRedirect('/init', true)).toBe('/');
    expect(initGateRedirect('/', true)).toBeNull();
    expect(initGateRedirect('/calendar', true)).toBeNull();
  });

  it('always allows static assets so the init page can load its scripts', () => {
    for (const path of ['/_next/static/chunks/main.js', '/favicon.ico', '/icon.png', '/robots.txt', '/sitemap.xml']) {
      expect(initGateRedirect(path, false)).toBeNull();
      expect(initGateRedirect(path, true)).toBeNull();
    }
  });
});

describe('初始化门禁（挂在站点路由上）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('next');
  });

  it('未初始化时页面 302 到 /init；初始化后写入 .env 并锁定 /init 跳回首页', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-'));
    const webDir = join(dir, 'web');
    mkdirSync(join(webDir, '.next'), { recursive: true });
    writeFileSync(join(webDir, '.next', 'BUILD_ID'), 'test-build');
    const envFile = join(dir, '.env');
    writeFileSync(envFile, 'DB_BACKEND=sqlite\n');

    // 用假的 Next 服务器替代真实 next()，避免测试依赖 next build 产物。
    vi.doMock('next', () => ({
      default: () => ({
        prepare: async () => undefined,
        getRequestHandler: () => (req: { url?: string }, res: { statusCode: number; end: (b: string) => void }) => {
          res.statusCode = 200;
          res.end(`next:${req.url ?? '/'}`);
        },
      }),
    }));

    const app = await buildServer(join(dir, 'gate.db'), {
      apiKeys: [],
      webAppDir: webDir,
      envFile,
    });
    try {
      // 未初始化：首页与任意页面都跳到 /init，/init 自身放行。
      const home = await app.inject({ method: 'GET', url: '/' });
      expect(home.statusCode).toBe(302);
      expect(home.headers.location).toBe('/init');

      const calendar = await app.inject({ method: 'GET', url: '/calendar/2026/10' });
      expect(calendar.statusCode).toBe(302);
      expect(calendar.headers.location).toBe('/init');

      const initPage = await app.inject({ method: 'GET', url: '/init' });
      expect(initPage.statusCode).toBe(200);
      expect(initPage.body).toBe('next:/init');

      // 静态资源不拦
      const asset = await app.inject({ method: 'GET', url: '/_next/static/chunks/main.js' });
      expect(asset.statusCode).toBe(200);

      // 未初始化时 POST 页面返回 503 而不是 302：
      // 302 会让浏览器把 POST 降级成 GET 并丢掉请求体（Server Action 语义被破坏）。
      const post = await app.inject({ method: 'POST', url: '/some-page' });
      expect(post.statusCode).toBe(503);
      expect(post.headers['retry-after']).toBe('5');

      // API 不受页面门禁影响
      const status0 = await app.inject({ method: 'GET', url: '/api/v1/system/status' });
      expect(status0.statusCode).toBe(200);
      expect(status0.json().data.initialized).toBe(false);

      // 初始化：写入 .env 的 is_initialized=true，并立即解除门禁
      const initRes = await app.inject({
        method: 'POST',
        url: '/api/v1/system/init',
        payload: { username: 'admin', email: 'admin@example.com', password: 'password123' },
      });
      expect(initRes.statusCode).toBe(201);
      expect(readEnvFileValue(envFile, 'is_initialized')).toBe('true');
      expect(readEnvFileValue(envFile, 'DB_BACKEND')).toBe('sqlite');

      const status1 = await app.inject({ method: 'GET', url: '/api/v1/system/status' });
      expect(status1.json().data.initialized).toBe(true);

      // 已初始化：/init 被锁定跳回首页，其他页面正常放行
      const locked = await app.inject({ method: 'GET', url: '/init' });
      expect(locked.statusCode).toBe(302);
      expect(locked.headers.location).toBe('/');

      const homeAfter = await app.inject({ method: 'GET', url: '/' });
      expect(homeAfter.statusCode).toBe(200);
      expect(homeAfter.body).toBe('next:/');
      // 站点页面走 Next 直写 raw，安全头必须也落到这条响应上
      expect(homeAfter.headers['x-content-type-options']).toBe('nosniff');
      expect(String(homeAfter.headers['content-security-policy'])).toContain("default-src 'self'");

      // 再次初始化被拒绝
      const again = await app.inject({
        method: 'POST',
        url: '/api/v1/system/init',
        payload: { username: 'other', email: 'other@example.com', password: 'password123' },
      });
      expect(again.statusCode).toBe(409);
    } finally {
      await app.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('空 Fastify 上的门禁路由验证', () => {
  it('initGateRedirect 的返回值可直接用于 302 跳转', async () => {
    const app = Fastify();
    app.get('/', async (_req, reply) => {
      const target = initGateRedirect('/', false);
      if (target) return reply.redirect(target, 302);
      return 'home';
    });
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/init');
    await app.close();
  });
});
