import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';

describe('api server', () => {
  it('responds to /health', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'api-'));
    const app = await buildServer(join(dir, 'test.db'));
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
    await app.close();
  });
});