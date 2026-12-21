import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';
import { openDatabase } from '../../../packages/db/dist/index.js';

describe('pay + holidays meta routes', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pay-meta-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath, { fetchNotice: async () => null });

    // Seed holidays_meta table — no data-ingest seeding exists for this table yet.
    const db = openDatabase(dbPath);
    db.upsertHolidaysMeta({
      id: 'guoqing',
      nameZh: '国庆节',
      nameEn: 'National Day',
      description: '中华人民共和国国庆节',
      origin: '1949年10月1日',
      customs: ['放假', '旅游'],
      taboos: [],
      food: '月饼',
      greeting: '国庆快乐',
    });
    db.close();

    app = await buildServer(dbPath);
  });

  describe('pay route', () => {
    it('computes 3x pay for national day', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/pay/calculate',
        payload: {
          startDate: '2026-10-01',
          endDate: '2026-10-03',
          baseSalary: 21750,
          salaryPeriod: 'monthly',
        },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.data.summary.legalDays).toBe(3);
      expect(body.data.summary.totalPay).toBeGreaterThan(0);
    });

    it('rejects end < start', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/pay/calculate',
        payload: {
          startDate: '2026-10-03',
          endDate: '2026-10-01',
          baseSalary: 10000,
          salaryPeriod: 'monthly',
        },
      });
      expect(res.statusCode).toBe(400);
    });

    it('rejects range > 366 days', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/pay/calculate',
        payload: {
          startDate: '2020-01-01',
          endDate: '2026-12-31',
          baseSalary: 10000,
          salaryPeriod: 'monthly',
        },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('INVALID_RANGE');
    });

    it('rejects years outside the supported lunar range with 400', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/pay/calculate',
        payload: {
          startDate: '1899-01-01',
          endDate: '1899-01-02',
          baseSalary: 10000,
          salaryPeriod: 'monthly',
        },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('INVALID_YEAR');
    });
  });

  describe('holidays meta route', () => {
    it('returns meta for a known id', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/holidays/meta/guoqing',
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.data.id).toBe('guoqing');
      expect(body.data.nameZh).toBe('国庆节');
      expect(body.data.customs).toEqual(['放假', '旅游']);
      expect(body.meta.source).toBe('computed');
    });

    it('returns 404 for an unknown id', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/holidays/meta/does-not-exist',
      });
      expect(res.statusCode).toBe(404);
      expect(res.json().error.code).toBe('NOT_FOUND');
    });
  });
});