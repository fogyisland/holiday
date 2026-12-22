import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { DataStore } from '@holiday/db';
import { buildServer } from '../src/server.js';
import { hashToken } from '../src/lib/security.js';

/**
 * MCP 端点。
 *
 * 走真实的 JSON-RPC 往返（`initialize` → `tools/list` → `tools/call`），
 * 而不是直接调内部函数——协议层的兼容性问题只有这样才测得出来。
 *
 * ## Token 门禁
 *
 * `requireTokenForMcp` 默认**开启**（见 `packages/shared` 的默认设置）：
 * MCP 里暴露了排课 / 排班这类纯计算型工具，匿名开放等于把 CPU 摆在公网上。
 * 所以这里要覆盖三条路径：
 * 1. 默认（门禁开）+ 无凭证 → 401；
 * 2. 默认（门禁开）+ 有效 MCP Token → 200；
 * 3. 运维把门禁关掉 → 匿名也能用。
 */
describe('MCP 服务', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let db: DataStore;
  let mcpToken: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mcp-'));
    app = await buildServer(join(dir, 'test.db'));
    db = (app as unknown as { db: DataStore }).db;

    // 建一个用户 + 一张 MCP 专用 Token
    const user = await db.createUser({
      id: randomUUID(),
      username: 'mcp-user',
      email: 'mcp@example.com',
      passwordHash: 'x:y',
      role: 'user',
      status: 'active',
    });
    mcpToken = 'mcp_testtoken_0123456789abcdef';
    await db.createApiToken({
      id: randomUUID(),
      tokenHash: hashToken(mcpToken),
      tokenPrefix: 'mcp_testtok…',
      userId: user.id,
      applicationId: null,
      kind: 'mcp',
      name: 'test',
      rateLimit: 0,
      expiresAt: null,
    });
  });

  beforeEach(async () => {
    // 每个用例都从「门禁开」开始，避免用例之间互相污染。
    await db.saveSystemSettings({ requireTokenForMcp: true }, 'test');
  });

  /** MCP JSON-RPC 响应的最小形状（测试用）。 */
  interface JsonRpcBody {
    result: {
      serverInfo: { name?: string };
      capabilities: { tools?: unknown };
      tools?: unknown;
      resources?: unknown;
      content: Array<{ text: string }>;
      isError?: boolean;
    };
    error?: { code?: unknown; message?: string };
  }

  async function rpc(
    method: string,
    params: unknown,
    headers: Record<string, string> = {},
  ): Promise<{ status: number; body: JsonRpcBody }> {
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: { accept: 'application/json, text/event-stream', ...headers },
      payload: { jsonrpc: '2.0', id: 1, method, params },
    });
    const body = res.body;
    const line = body.split('\n').find((l: string) => l.startsWith('data: '));
    return {
      status: res.statusCode,
      body: line ? JSON.parse(line.slice(6)) : JSON.parse(body),
    };
  }

  /** 带有效 MCP Token 的 RPC。 */
  async function rpcAuthed(method: string, params: unknown): Promise<JsonRpcBody> {
    const res = await rpc(method, params, { 'x-api-key': mcpToken });
    expect(res.status, `RPC ${method} 失败：${JSON.stringify(res.body).slice(0, 200)}`).toBe(200);
    return res.body;
  }

  it('门禁开启时，无凭证的调用被拒绝', async () => {
    const res = await rpc('tools/list', {});
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe('MCP_TOKEN_REQUIRED');
  });

  it('门禁开启时，带有效 MCP Token 可以正常调用', async () => {
    const result = await rpcAuthed('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0' },
    });
    expect(result.result.serverInfo.name).toBe('holiday');
    expect(result.result.capabilities.tools).toBeDefined();
  });

  it('运维关闭门禁后，匿名也能调用', async () => {
    await db.saveSystemSettings({ requireTokenForMcp: false }, 'test');
    const res = await rpc('tools/list', {});
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.result.tools)).toBe(true);
  });

  it('initialize 返回服务器信息与能力', async () => {
    const result = await rpcAuthed('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0' },
    });
    expect(result.result.serverInfo.name).toBe('holiday');
    expect(result.result.capabilities.tools).toBeDefined();
  });

  it('tools/list 暴露多个工具', async () => {
    const result = await rpcAuthed('tools/list', {});
    const tools = result.result.tools as Array<{ name: string; description?: string }>;
    expect(tools.length).toBeGreaterThanOrEqual(10);
    const names = tools.map((t) => t.name);
    for (const expected of [
      'get_today',
      'get_holidays',
      'get_calendar',
      'get_calendar_day',
      'get_lunar',
      'get_solar_terms',
      'get_almanac',
      'get_horoscope',
      'calculate_pay',
      'calculate_pension',
      'generate_shift_schedule',
      'generate_timetable',
      'list_api_endpoints',
    ]) {
      expect(names, `缺少工具 ${expected}`).toContain(expected);
    }
  });

  it('每个工具都有说明', async () => {
    const result = await rpcAuthed('tools/list', {});
    for (const tool of result.result.tools as Array<{ name: string; description?: string }>) {
      expect((tool.description ?? '').length, `${tool.name} 缺少说明`).toBeGreaterThan(5);
    }
  });

  it('resources/list 暴露资源', async () => {
    const result = await rpcAuthed('resources/list', {});
    expect((result.result.resources as unknown[]).length).toBeGreaterThanOrEqual(1);
  });

  it('tools/call 能返回真实数据', async () => {
    const result = await rpcAuthed('tools/call', {
      name: 'get_calendar_day',
      arguments: { date: '2026-10-01' },
    });
    const text = result.result.content[0].text as string;
    const payload = JSON.parse(text) as { day: { date: string }; almanac: { yi: string[] } };
    expect(payload.day.date).toBe('2026-10-01');
    expect(payload.almanac.yi.length).toBeGreaterThan(0);
  });

  it('tools/call 能跑纯计算工具', async () => {
    const result = await rpcAuthed('tools/call', {
      name: 'calculate_pension',
      arguments: {
        gender: 'male',
        birthYear: 1965,
        birthMonth: 1,
        startYear: 1985,
        startMonth: 1,
        contributionBase: 5000,
        wageBase: 5000,
      },
    });
    const text = result.result.content[0].text as string;
    const payload = JSON.parse(text) as { totalMonthly: number };
    expect(payload.totalMonthly).toBeGreaterThan(0);
  });

  it('tools/call 报参数错误而不是崩掉', async () => {
    const result = await rpcAuthed('tools/call', {
      name: 'get_calendar_day',
      arguments: { date: '不是日期' },
    });
    expect(result.result.isError ?? result.error).toBeTruthy();
  });
});
