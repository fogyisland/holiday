import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('horoscope route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'horoscope-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath, { fetchNotice: async () => null });
    app = await buildServer(dbPath);
  });

  it('returns 12 signs for a date', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/horoscope?date=2026-08-10',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.length).toBe(12);
  });

  it('returns single sign when filter', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/horoscope?date=2026-08-10&sign=aries',
    });
    expect(res.json().data.length).toBe(1);
    expect(res.json().data[0].sign).toBe('aries');
  });

  it('falls back to on-demand generation for years not yet ingested', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/horoscope?date=2028-08-10',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(12);
    const single = await app.inject({
      method: 'GET',
      url: '/api/v1/horoscope?date=2028-08-10&sign=aries',
    });
    expect(single.json().data).toHaveLength(1);
    expect(single.json().data[0].scores.overall).toBeGreaterThanOrEqual(1);
  });
});
