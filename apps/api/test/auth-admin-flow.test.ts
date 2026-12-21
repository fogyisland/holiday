import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';

function extractCookie(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('系统初始化、用户认证、Token 审批制与后台设置', () => {
  let dir: string;
  let dbPath: string;
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'holiday-auth-'));
    dbPath = join(dir, 'holiday.db');
    app = await buildServer(dbPath, { apiKeys: [] });
  });

  afterEach(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('未初始化时公开注册被拒绝（防止绕过 /init 直接拿到管理员）', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'sneaky', email: 'sneaky@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('SYSTEM_NOT_INITIALIZED');
  });

  it('畸形的会话 Cookie 不会导致 500', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: 'holiday_session=%E0%A4%A' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('完整闭环：初始化 -> 注册 -> 申请 Token -> 审批签发 -> MCP 门禁 -> 吊销', async () => {
    // 1. 未初始化状态
    const status0 = await app.inject({ method: 'GET', url: '/api/v1/system/status' });
    expect(status0.statusCode).toBe(200);
    expect(status0.json().data.initialized).toBe(false);

    // 2. 初始化创建管理员并保存设置
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'rootadmin',
        email: 'admin@example.com',
        password: 'password123',
        siteName: '节假日测试站',
        allowRegistration: true,
        requireTokenForMcp: false,
      },
    });
    expect(initRes.statusCode).toBe(201);
    const adminCookie = extractCookie(initRes.headers['set-cookie']);
    expect(adminCookie).toContain('holiday_session=');

    // 3. 重复初始化应被拒绝
    const initAgain = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'other',
        email: 'other@example.com',
        password: 'password123',
      },
    });
    expect(initAgain.statusCode).toBe(409);

    // 4. 普通用户注册
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        username: 'alice',
        email: 'alice@example.com',
        password: 'password123',
      },
    });
    expect(regRes.statusCode).toBe(201);
    const userCookie = extractCookie(regRes.headers['set-cookie']);
    expect(regRes.json().data.user.role).toBe('user');

    // 5. 普通用户不可访问后台
    const forbidden = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/overview',
      headers: { cookie: userCookie },
    });
    expect(forbidden.statusCode).toBe(403);

    // 6. 普通用户提交 MCP Token 申请
    const applyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/me/applications',
      headers: { cookie: userCookie },
      payload: {
        kind: 'mcp',
        name: 'AI 排班助手',
        purpose: '内部机器人调用节假日与万年历 MCP 工具',
        requestedRateLimit: 300,
      },
    });
    expect(applyRes.statusCode).toBe(201);
    const appId = applyRes.json().data.application.id as string;

    // 7. 管理员审批通过并获取一次性明文 Token
    const reviewRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/applications/${appId}/review`,
      headers: { cookie: adminCookie },
      payload: { action: 'approve', note: '核准', rateLimit: 400 },
    });
    expect(reviewRes.statusCode).toBe(200);
    const issuedToken = reviewRes.json().data.issuedToken as {
      id: string;
      secret: string;
      rateLimit: number;
    };
    expect(issuedToken.secret.startsWith('mcp_')).toBe(true);
    expect(issuedToken.rateLimit).toBe(400);

    // 8. 管理员开启 MCP Token 审批门禁（写入数据库）
    const saveSettings = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/settings',
      headers: { cookie: adminCookie },
      payload: { requireTokenForMcp: true },
    });
    expect(saveSettings.statusCode).toBe(200);
    expect(saveSettings.json().data.settings.requireTokenForMcp).toBe(true);

    // 9. 匿名访问 /mcp 应返回 401
    const mcpAnon = await app.inject({
      method: 'POST',
      url: '/mcp',
      payload: {},
    });
    expect(mcpAnon.statusCode).toBe(401);
    expect(mcpAnon.json().error.code).toBe('MCP_TOKEN_REQUIRED');

    // 10. 持已批准 Token 访问 /mcp 可通过鉴权门禁（不再是 401）
    const mcpAuthed = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        'x-api-key': issuedToken.secret,
        accept: 'application/json, text/event-stream',
      },
      payload: {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test', version: '1.0.0' },
        },
      },
    });
    expect(mcpAuthed.statusCode).not.toBe(401);

    // 11. 管理员吊销 Token 后再次访问 /mcp 应返回 401
    const revokeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/tokens/${issuedToken.id}/revoke`,
      headers: { cookie: adminCookie },
    });
    expect(revokeRes.statusCode).toBe(200);

    const mcpRevoked = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: { 'x-api-key': issuedToken.secret },
      payload: {},
    });
    expect(mcpRevoked.statusCode).toBe(401);

    // 12. 审计日志已记录关键动作
    const logsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs',
      headers: { cookie: adminCookie },
    });
    expect(logsRes.statusCode).toBe(200);
    const actions = (logsRes.json().data.logs as Array<{ action: string }>).map((l) => l.action);
    expect(actions).toContain('system.init');
    expect(actions).toContain('application.approve');
    expect(actions).toContain('settings.update');
    expect(actions).toContain('token.revoke');
  });
});
