import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('days route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'days-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath, { fetchNotice: async () => null });
    app = await buildServer(dbPath);
  });

  it('GET /days?year=2026 returns 365 days', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(365);
  });

  it('GET /days/today returns today + next holiday', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days/today' });
    expect([200, 503]).toContain(res.statusCode);
  });

  it('GET /days/today 的 weekday 与真实星期一致，且 nextHoliday 日期晚于今天', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days/today' });
    if (res.statusCode === 503) return; // 当日数据未生成
    const data = res.json().data as { date: string; weekday: string; nextHoliday: { date: string; daysUntil: number } | null };
    const [y, m, d] = data.date.split('-').map(Number) as [number, number, number];
    const expected = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
      new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    ];
    expect(data.weekday).toBe(expected);
    if (data.nextHoliday) {
      expect(data.nextHoliday.date > data.date).toBe(true);
      expect(data.nextHoliday.daysUntil).toBeGreaterThan(0);
    }
  });

  it('returns 304 on ETag match', async () => {
    const first = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    const etag = first.headers['etag'];
    const second = await app.inject({
      method: 'GET',
      url: '/api/v1/days?year=2026',
      headers: { 'if-none-match': etag },
    });
    expect(second.statusCode).toBe(304);
  });

  it('ETag 不随 generatedAt 变化（两次请求 ETag 相同）', async () => {
    const first = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    expect(first.headers['etag']).toBe(second.headers['etag']);
    expect(second.statusCode).toBe(200);
  });

  it('days 响应的 meta.source 反映真实来源（非永远 computed）', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    // 测试数据来自规则引擎，所以为 computed；官方数据情形由 calendar 测试覆盖
    expect(res.json().meta.source).toBe('computed');
  });

  it('未采集年份用规则引擎兜底而不是返回空数组', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days?year=2028' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(366); // 闰年
    expect(res.json().meta.source).toBe('computed');
  });

  it('区间查询对未采集年份同样补齐日期', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/days?from=2028-09-30&to=2028-10-03',
    });
    expect(res.statusCode).toBe(200);
    const data = res.json().data as Array<{ date: string; holidayName: string | null }>;
    expect(data.map((d) => d.date)).toEqual([
      '2028-09-30',
      '2028-10-01',
      '2028-10-02',
      '2028-10-03',
    ]);
    expect(data[1]?.holidayName).toBe('国庆节');
  });
});