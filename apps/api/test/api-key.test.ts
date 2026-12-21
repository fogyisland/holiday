import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';
import type { ApiKeyRecord } from '../src/lib/auth.js';

const API_KEYS: ApiKeyRecord[] = [{ key: 'a-key' }, { key: 'another-key' }];

function extractCookie(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('API Key 鉴权', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apikey-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath, { fetchNotice: async () => null });
    app = await buildServer(dbPath, { apiKeys: API_KEYS });
  });

  it('排班示例名单的字段是齐全的', async () => {
    // 字段缺失会让前端渲染时炸掉（曾经踩过：unavailableDates 缺失，
    // 页面直接白屏）。这里把形状钉住。
    const res = await app.inject({ method: 'GET', url: '/api/v1/schedule/sample' });
    expect(res.statusCode).toBe(200);
    const data = res.json().data as {
      staff: Array<{ id: string; name: string; unavailableDates?: string[]; weeklyRestDays?: number[] }>;
      shifts: Array<{ id: string }>;
      constraints?: { holidays?: string[] };
    };
    expect(data.staff.length).toBeGreaterThan(0);
    for (const person of data.staff) {
      expect(person.id).toBeTruthy();
      expect(person.name).toBeTruthy();
      expect(Array.isArray(person.unavailableDates)).toBe(true);
      expect(Array.isArray(person.weeklyRestDays)).toBe(true);
    }
    expect(data.shifts.length).toBeGreaterThan(0);
    expect(Array.isArray(data.constraints?.holidays)).toBe(true);
  });

  it('数据类端点全部公开，不需要 Key', async () => {    for (const url of [
      '/api/v1/days?year=2026',
      '/api/v1/calendar?year=2026&month=10',
      '/api/v1/solar-terms?year=2026',
      '/api/v1/zodiac-signs',
      '/api/v1/export/calendar?from=2026-10-01&to=2026-10-07',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(200);
    }
  });

  it('未配置 API_KEYS 时后台端点整体关闭（403）', async () => {
    const closed = await buildServer(dbPath, { apiKeys: [] });
    const res = await closed.inject({ method: 'GET', url: '/api/v1/admin/leads' });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
    await closed.close();
  });

  it('后台端点缺少 Key 时返回 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/leads' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });

  it('无效的 Key 不放行', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/leads',
      headers: { 'x-api-key': 'nope' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('有效的 Key 可以读取线索', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/leads',
      headers: { 'x-api-key': 'a-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.leads).toBeInstanceOf(Array);
  });

  it('Authorization: Bearer 与 X-API-Key 等价', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/leads',
      headers: { authorization: 'Bearer another-key' },
    });
    expect(res.statusCode).toBe(200);
  });

  it('响应头标明当前配额类别', async () => {
    const anon = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    expect(anon.headers['x-ratelimit-class']).toBe('anonymous');

    const keyed = await app.inject({
      method: 'GET',
      url: '/api/v1/days?year=2026',
      headers: { 'x-api-key': 'a-key' },
    });
    expect(keyed.headers['x-ratelimit-class']).toBe('keyed');
  });

  it('带 Key 与匿名请求进入不同的配额桶', async () => {
    // 两个桶的额度不同（120 vs 600），因此带 Key 的请求不会因为
    // 同一 IP 下的匿名请求而被限流。
    const anon = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    const keyed = await app.inject({
      method: 'GET',
      url: '/api/v1/days?year=2026',
      headers: { 'x-api-key': 'a-key' },
    });
    expect(anon.headers['x-ratelimit-limit']).toBe('120');
    expect(keyed.headers['x-ratelimit-limit']).toBe('600');
  });

  it('默认不开放跨域（CORS 关闭）', async () => {
    // 本站是同源部署（站点与 API 同一个端口），默认不需要跨域。
    // 「反射任意 Origin」意味着将来有人打开 credentials 或把 Cookie 的
    // SameSite 改成 None，就立刻变成账号接管 —— 所以默认关闭。
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/days?year=2026',
      headers: { origin: 'https://example.com' },
    });
    expect(res.headers['access-control-allow-origin']).toBeFalsy();
  });

  it('显式配置 CORS_ORIGINS 后按名单放行', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cors-'));
    const previous = process.env.CORS_ORIGINS;
    process.env.CORS_ORIGINS = 'https://allowed.example';
    try {
      const corsApp = await buildServer(join(dir, 'test.db'));
      const allowed = await corsApp.inject({
        method: 'GET',
        url: '/api/v1/days?year=2026',
        headers: { origin: 'https://allowed.example' },
      });
      expect(allowed.headers['access-control-allow-origin']).toBeTruthy();

      const denied = await corsApp.inject({
        method: 'GET',
        url: '/api/v1/days?year=2026',
        headers: { origin: 'https://evil.example' },
      });
      expect(denied.headers['access-control-allow-origin']).toBeFalsy();
      await corsApp.close();
    } finally {
      if (previous === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = previous;
    }
  });

  it('数据库签发 Token 进入带 Key 配额桶（x-ratelimit-class=keyed）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apikey-token-'));
    const tokenApp = await buildServer(join(dir, 'test.db'), { apiKeys: [] });
    const init = await tokenApp.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'admin',
        email: 'admin@example.com',
        password: 'password123',
        allowRegistration: true,
      },
    });
    const adminCookie = extractCookie(init.headers['set-cookie']);
    const reg = await tokenApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'bob', email: 'bob@example.com', password: 'password123' },
    });
    const userCookie = extractCookie(reg.headers['set-cookie']);
    const apply = await tokenApp.inject({
      method: 'POST',
      url: '/api/v1/me/applications',
      headers: { cookie: userCookie },
      payload: { kind: 'api', name: '测试应用', purpose: '验证 Token 限流分桶' },
    });
    const appId = apply.json().data.application.id as string;
    const review = await tokenApp.inject({
      method: 'POST',
      url: `/api/v1/admin/applications/${appId}/review`,
      headers: { cookie: adminCookie },
      payload: { action: 'approve', rateLimit: 321 },
    });
    const secret = review.json().data.issuedToken.secret as string;
    const res = await tokenApp.inject({
      method: 'GET',
      url: '/api/v1/days?year=2026',
      headers: { 'x-api-key': secret },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['x-ratelimit-class']).toBe('keyed');
    expect(res.headers['x-ratelimit-limit']).toBe('321');
    await tokenApp.close();
  });

  it('系统初始化设置的自定义限流值会生效', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apikey-limit-'));
    const custom = await buildServer(join(dir, 'test.db'), { apiKeys: [] });
    const init = await custom.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'admin',
        email: 'admin@example.com',
        password: 'password123',
        anonymousRateLimit: 45,
        keyedRateLimit: 900,
      },
    });
    expect(init.statusCode).toBe(201);
    const res = await custom.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    expect(res.headers['x-ratelimit-limit']).toBe('45');
    const status = await custom.inject({ method: 'GET', url: '/api/v1/system/status' });
    expect(status.json().data.dbBackend).toBe('sqlite');
    await custom.close();
  });
});
