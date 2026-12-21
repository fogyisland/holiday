import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';

/**
 * MCP 端点。
 *
 * 走真实的 JSON-RPC 往返（`initialize` → `tools/list` → `tools/call`），
 * 而不是直接调内部函数——协议层的兼容性问题只有这样才测得出来。
 */
describe('MCP 服务', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mcp-'));
    app = await buildServer(join(dir, 'test.db'));
  });

  async function rpc(method: string, params: unknown): Promise<any> {
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: { accept: 'application/json, text/event-stream' },
      payload: { jsonrpc: '2.0', id: 1, method, params },
    });
    expect(res.statusCode).toBe(200);
    const body = res.body;
    const line = body.split('\n').find((l: string) => l.startsWith('data: '));
    if (!line) throw new Error(`响应里没有 SSE data 行：${body.slice(0, 200)}`);
    return JSON.parse(line.slice(6));
  }

  it('initialize 返回服务器信息与能力', async () => {
    const result = await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0' },
    });
    expect(result.result.serverInfo.name).toBe('holiday');
    expect(result.result.capabilities.tools).toBeDefined();
  });

  it('tools/list 暴露多个工具', async () => {
    const result = await rpc('tools/list', {});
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
    const result = await rpc('tools/list', {});
    for (const tool of result.result.tools as Array<{ name: string; description?: string }>) {
      expect((tool.description ?? '').length, `${tool.name} 缺少说明`).toBeGreaterThan(5);
    }
  });

  it('resources/list 暴露资源', async () => {
    const result = await rpc('resources/list', {});
    expect((result.result.resources as unknown[]).length).toBeGreaterThanOrEqual(1);
  });

  it('tools/call 能返回真实数据', async () => {
    const result = await rpc('tools/call', {
      name: 'get_calendar_day',
      arguments: { date: '2026-10-01' },
    });
    const text = result.result.content[0].text as string;
    const payload = JSON.parse(text) as { day: { date: string }; almanac: { yi: string[] } };
    expect(payload.day.date).toBe('2026-10-01');
    expect(payload.almanac.yi.length).toBeGreaterThan(0);
  });

  it('tools/call 能跑纯计算工具', async () => {
    const result = await rpc('tools/call', {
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
    const result = await rpc('tools/call', {
      name: 'get_calendar_day',
      arguments: { date: '不是日期' },
    });
    expect(result.result.isError ?? result.error).toBeTruthy();
  });
});
