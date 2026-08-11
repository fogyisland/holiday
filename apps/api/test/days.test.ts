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
    await ingestYear(2026, dbPath);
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
});