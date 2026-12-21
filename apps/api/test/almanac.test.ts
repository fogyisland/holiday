import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('almanac route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'almanac-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath, { fetchNotice: async () => null });
    app = await buildServer(dbPath);
  });

  it('returns almanac for a date', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?date=2026-08-10' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.length).toBe(1);
    expect(body.data[0].yi).toBeDefined();
  });

  it('returns range', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?from=2026-08-01&to=2026-08-03' });
    expect(res.json().data.length).toBe(3);
  });

  it('rejects invalid range', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?date=2026-08-10&from=2026-08-01' });
    expect(res.statusCode).toBe(400);
  });

  it('rejects non-existent date and cross-year out of lunar support', async () => {
    const badDate = await app.inject({ method: 'GET', url: '/api/v1/almanac?date=2026-02-30' });
    expect(badDate.statusCode).toBe(400);
    const out = await app.inject({
      method: 'GET',
      url: '/api/v1/almanac?from=2100-12-30&to=2101-01-02',
    });
    expect(out.statusCode).toBe(400);
  });

  it('falls back to on-demand computation for years not yet ingested', async () => {
    // 库里只采集了 2026；未采集年份不应返回空数组。
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?date=2028-06-01' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data).toHaveLength(1);
    expect(body.data[0].date).toBe('2028-06-01');
    expect(body.data[0].yi.length).toBeGreaterThan(0);
    expect(body.data[0].chong).toMatch(/^冲.+煞.+$/);
    expect(body.data[0].pengzu.gan.length).toBeGreaterThan(0);
  });
});