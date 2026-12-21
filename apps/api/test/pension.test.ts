import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';

describe('退休金计算端点', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pension-'));
    app = await buildServer(join(dir, 'test.db'));
  });

  it('GET /pension/statutory 按出生年月推算法定退休年龄', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/pension/statutory?birthYear=1965&birthMonth=1&gender=male',
    });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.delayMonths).toBe(1);
    expect(data.retirementAgeMonths).toBe(60 * 12 + 1);
    expect(data.retirementYear).toBe(2025);
    expect(data.retirementMonth).toBe(2);
  });

  it('GET /pension/statutory 拒绝非法参数', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/pension/statutory?birthYear=1965&birthMonth=1&gender=unknown',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_QUERY');
  });

  it('POST /pension/calculate 给出三部分构成与替代率', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pension/calculate',
      payload: {
        gender: 'male',
        birthYear: 1965,
        birthMonth: 1,
        startYear: 1985,
        startMonth: 1,
        retirementYear: 2025,
        retirementMonth: 6,
        contributionBase: 5000,
        wageBase: 5000,
        contributionIndex: 1,
        accountRate: 3,
      },
    });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.retirementMonths).toBe(132);
    expect(data.basePension).toBeGreaterThan(0);
    expect(data.accountPension).toBeGreaterThan(0);
    expect(data.totalMonthly).toBeCloseTo(
      data.basePension + data.accountPension + data.transitionalPension,
      1,
    );
    expect(data.replacementRate).toBeGreaterThan(0);
    expect(data.meetsMinimum).toBe(true);
    expect(data.rules.length).toBeGreaterThan(0);
  });

  it('POST /pension/calculate 缺少必填字段返回 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pension/calculate',
      payload: { gender: 'male' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_BODY');
  });

  it('POST /pension/calculate 参加工作晚于退休时返回 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pension/calculate',
      payload: {
        gender: 'male',
        birthYear: 1980,
        birthMonth: 1,
        startYear: 2026,
        startMonth: 12,
        retirementYear: 2025,
        retirementMonth: 1,
        contributionBase: 5000,
        wageBase: 5000,
        contributionIndex: 1,
        accountRate: 3,
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_RANGE');
  });

  it('POST /pension/calculate 不缓存', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pension/calculate',
      payload: {
        gender: 'female50',
        birthYear: 1975,
        birthMonth: 1,
        startYear: 1995,
        startMonth: 1,
        contributionBase: 4000,
        wageBase: 4000,
        contributionIndex: 1,
        accountRate: 3,
      },
    });
    expect(res.headers['cache-control']).toBe('no-store');
    // 不给退休年月时按法定退休年月算
    expect(res.json().data.retirementYear).toBe(res.json().data.statutory.retirementYear);
  });
});
