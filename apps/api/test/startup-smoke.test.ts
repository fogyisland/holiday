import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';

describe('startup smoke', () => {
  it('boots and serves a health response', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'api-startup-'));
    const app = await buildServer(join(dir, 'startup.db'));
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['etag']).toBeTruthy();
    await app.close();
  });
});