import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';
import { parseNoticeText } from '../../../packages/data-ingest/dist/parsers/holidayNotice.js';

describe('万年历端点', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'calendar-'));
    const dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath, { fetchNotice: async () => null });
    app = await buildServer(dbPath);
  });

  it('GET /calendar?year=2026 返回整年 365 天', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/calendar?year=2026' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.days).toHaveLength(365);
    expect(body.data.year).toBe(2026);
    expect(body.data.month).toBeNull();
  });

  it('GET /calendar?year=2026&month=10 返回该月 31 天且带农历', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/calendar?year=2026&month=10',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.days).toHaveLength(31);
    expect(body.data.month).toBe(10);

    const first = body.data.days[0];
    expect(first.date).toBe('2026-10-01');
    expect(first.weekday).toBe('Thursday');
    expect(first.weekdayZh).toBe('星期四');
    expect(first.lunar.monthZh).toBe('八月');
    expect(first.lunar.dayZh).toBe('廿一');
    expect(first.lunar.ganzhiDay).toBe('戊申');
    expect(first.lunar.shengXiao).toBe('马');
  });

  it('万年历给出法定节假日与调休标记', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/calendar?year=2026&month=10',
    });
    const days = res.json().data.days as Array<{
      date: string;
      holidayName: string | null;
      dayType: string;
      payMultiplier: number;
    }>;
    const nationalDay = days.find((d) => d.date === '2026-10-01');
    expect(nationalDay?.holidayName).toBe('国庆节');
    expect(nationalDay?.dayType).toBe('legal');
    expect(nationalDay?.payMultiplier).toBe(3);
  });

  it('未采集的年份用规则引擎兜底并标注来源', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/calendar?year=2031' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.fromDatabase).toBe(false);
    expect(body.data.days).toHaveLength(365);
    // 2031-10-01 既是国庆节也是中秋节，规则引擎按固定规则优先。
    const nationalDay = body.data.days.find(
      (d: { date: string }) => d.date === '2031-10-01',
    );
    expect(nationalDay.holidayName).toBe('国庆节');
  });

  it('年份越界返回 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/calendar?year=1899' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_QUERY');
  });

  it('GET /calendar/day 返回单日详情与完整黄历', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/calendar/day?date=2026-10-01',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.date).toBe('2026-10-01');
    expect(body.data.day.holidayName).toBe('国庆节');
    expect(body.data.almanac.yi.length).toBeGreaterThan(0);
    expect(body.data.almanac.ji.length).toBeGreaterThan(0);
    expect(body.data.almanac.chong).toMatch(/^冲.+煞.+$/);
    expect(body.data.almanac.pengZuGan.length).toBeGreaterThan(0);
  });

  it('GET /solar-terms 返回某年的 24 个节气', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/solar-terms?year=2026' });
    expect(res.statusCode).toBe(200);
    const terms = res.json().data as Array<{ date: string; name: string }>;
    expect(terms).toHaveLength(24);
    expect(terms.find((t) => t.name === '寒露')?.date).toBe('2026-10-08');
    // 按日期升序
    const dates = terms.map((t) => t.date);
    expect([...dates].sort()).toEqual(dates);
  });

  it('GET /lunar 支持单日与区间', async () => {
    const single = await app.inject({
      method: 'GET',
      url: '/api/v1/lunar?date=2026-10-01',
    });
    expect(single.statusCode).toBe(200);
    expect(single.json().data).toHaveLength(1);
    expect(single.json().data[0].monthZh).toBe('八月');

    const range = await app.inject({
      method: 'GET',
      url: '/api/v1/lunar?from=2026-10-01&to=2026-10-03',
    });
    expect(range.statusCode).toBe(200);
    expect(range.json().data).toHaveLength(3);
  });

  it('GET /lunar 缺参数时返回 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/lunar' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_QUERY');
  });

  it('超大区间在展开前即被拒绝（不会卡死进程）', async () => {
    for (const url of [
      '/api/v1/lunar?from=1900-01-01&to=2100-12-31',
      '/api/v1/almanac?from=1900-01-01&to=2100-12-31',
      '/api/v1/export/calendar?from=1900-01-01&to=2100-12-31',
      '/api/v1/days?from=1900-01-01&to=2100-12-31',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(400);
      expect(res.json().error.code, url).toBe('INVALID_RANGE');
    }
  });

  it('超出万年历支持年份的区间返回 400 而不是 500', async () => {
    for (const url of [
      '/api/v1/export/calendar?from=1899-01-01&to=1899-01-02',
      '/api/v1/export/calendar?from=2101-01-01&to=2101-01-02',
      '/api/v1/days?from=1899-01-01&to=1899-01-02',
      '/api/v1/days?from=2101-01-01&to=2101-01-02',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(400);
      expect(res.json().error.code, url).toBe('INVALID_YEAR');
    }
  });

  it('GET /calendar/day 拒绝不存在的日期（2026-02-30）', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/calendar/day?date=2026-02-30',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_QUERY');
  });

  it('GET /almanac 拒绝不存在的日期', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/almanac?date=2026-02-30',
    });
    expect(res.statusCode).toBe(400);
  });

  it('日历/假期/黄历的 ETag 两次请求一致且支持弱校验 304', async () => {
    for (const url of [
      '/api/v1/calendar?year=2026&month=10',
      '/api/v1/holidays?year=2026',
      '/api/v1/almanac?date=2026-10-01',
      '/api/v1/horoscope?date=2026-10-01',
      '/api/v1/solar-terms?year=2026',
    ]) {
      const first = await app.inject({ method: 'GET', url });
      await new Promise((resolve) => setTimeout(resolve, 5));
      const second = await app.inject({ method: 'GET', url });
      expect(first.statusCode, url).toBe(200);
      expect(second.headers['etag'], url).toBe(first.headers['etag']);
      const weak = await app.inject({
        method: 'GET',
        url,
        headers: { 'if-none-match': `W/${String(first.headers['etag'])}` },
      });
      expect(weak.statusCode, url).toBe(304);
    }
  });

  it('GET /holidays 把连续的国庆节合并成一段', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/holidays?year=2026' });
    expect(res.statusCode).toBe(200);
    const holidays = res.json().data.holidays as Array<{
      name: string;
      start: string;
      end: string;
      days: number;
      legalDays: number;
    }>;
    // 规则引擎只标法定节假日：国庆节是 10 月 1–3 日，共 3 天。
    const nationalDay = holidays.find((h) => h.name === '国庆节');
    expect(nationalDay?.start).toBe('2026-10-01');
    expect(nationalDay?.end).toBe('2026-10-03');
    expect(nationalDay?.days).toBe(3);
    expect(nationalDay?.legalDays).toBe(3);
  });

  it('清明节落在清明节气当天，而不是农历四月初五', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/holidays?year=2026' });
    const holidays = res.json().data.holidays as Array<{ name: string; start: string }>;
    const qingming = holidays.find((h) => h.name === '清明节');
    // 2026 年清明是 4 月 5 日；农历四月初五却是 5 月 21 日——后者是错的。
    expect(qingming?.start).toBe('2026-04-05');
  });

  it('GET /zodiac-signs 返回 12 个星座', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/zodiac-signs' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(12);
  });

  it('GET /openapi.json 返回可解析的 OpenAPI 3.1 文档', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/openapi.json' });
    expect(res.statusCode).toBe(200);
    const doc = res.json();
    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths).length).toBeGreaterThanOrEqual(15);
    expect(doc.paths['/calendar']).toBeDefined();
    expect(doc.components.securitySchemes.ApiKeyAuth).toBeDefined();
  });
});

/**
 * 有官方公告时的样子。
 *
 * 公告给的是**放假安排**：2026 年国庆放 7 天，但法定节假日只有 10/1–10/3，
 * 其余 4 天是连休的休息日（2 倍工资）；公告还点名了 10 月 10 日补班。
 */
describe('万年历端点（官方公告数据）', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'calendar-official-'));
    const dbPath = join(dir, 'test.db');
    const notice = parseNoticeText(
      '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。9月20日（周日）、10月10日（周六）上班。' +
        '三、清明节：4月4日（周六）至6日（周一）放假，共3天。',
      2026,
    );
    await ingestYear(2026, dbPath, {
      fetchNotice: async () => ({ notice, sourceUrl: 'https://www.gov.cn/test.htm' }),
    });
    app = await buildServer(dbPath);
  });

  it('放假区段给出完整区间，并单列法定节假日天数', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/holidays?year=2026' });
    const holidays = res.json().data.holidays as Array<{
      name: string;
      start: string;
      end: string;
      days: number;
      legalDays: number;
    }>;
    const nationalDay = holidays.find((h) => h.name === '国庆节');
    expect(nationalDay?.start).toBe('2026-10-01');
    expect(nationalDay?.end).toBe('2026-10-07');
    expect(nationalDay?.days).toBe(7);
    // 7 天里只有 3 天是法定节假日（3 倍工资），其余是连休的休息日。
    expect(nationalDay?.legalDays).toBe(3);
  });

  it('清明放假区段是 4 月 4–6 日，其中 4 月 5 日是法定节假日', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/holidays?year=2026' });
    expect(res.json().meta.source).toBe('official');
    const holidays = res.json().data.holidays as Array<{
      name: string;
      start: string;
      end: string;
      legalDays: number;
    }>;
    const qingming = holidays.find((h) => h.name === '清明节');
    expect(qingming?.start).toBe('2026-04-04');
    expect(qingming?.end).toBe('2026-04-06');
    expect(qingming?.legalDays).toBe(1);
  });

  it('调休补班日在万年历里单独标出', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/calendar?year=2026&month=10',
    });
    const days = res.json().data.days as Array<{
      date: string;
      dayType: string;
      isMakeupWork: boolean;
      isObservedOff: boolean;
      payMultiplier: number;
      source: string;
    }>;
    const makeup = days.find((d) => d.date === '2026-10-10');
    expect(makeup?.isMakeupWork).toBe(true);
    expect(makeup?.dayType).toBe('work');
    expect(makeup?.payMultiplier).toBe(1);

    const observed = days.find((d) => d.date === '2026-10-05');
    expect(observed?.isObservedOff).toBe(true);
    expect(observed?.dayType).toBe('rest');
    expect(observed?.payMultiplier).toBe(2);

    const legal = days.find((d) => d.date === '2026-10-01');
    expect(legal?.dayType).toBe('legal');
    expect(legal?.payMultiplier).toBe(3);
    expect(legal?.source).toBe('official');
  });
});
