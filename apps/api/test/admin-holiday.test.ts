import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { aggregateHolidays } from '../src/routes/holidays.js';

/** 2026 年国务院办公厅公告原文（国办发明电〔2025〕7号）的片段。 */
const NOTICE_2026 =
  '一、元旦：1月1日（周四）至3日（周六）放假调休，共3天。1月4日（周日）上班。' +
  '二、春节：2月15日（农历腊月二十八、周日）至23日（农历正月初七、周一）放假调休，共9天。2月14日（周六）、2月28日（周六）上班。' +
  '三、清明节：4月4日（周六）至6日（周一）放假，共3天。' +
  '四、劳动节：5月1日（周五）至5日（周二）放假调休，共5天。5月9日（周六）上班。' +
  '五、端午节：6月19日（周五）至21日（周日）放假，共3天。' +
  '六、中秋节：9月25日（周五）至27日（周日）放假，共3天。' +
  '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。9月20日（周日）、10月10日（周六）上班。';

describe('假日数据后台', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'admin-holiday-'));
    app = await buildServer(join(dir, 'test.db'), {
      apiKeys: [{ key: 'admin-key' }],
    });
  });

  it('未配置 Key 时后台关闭', async () => {
    const closed = await buildServer(join(tmpdir(), 'closed.db'), { apiKeys: [] });
    const res = await closed.inject({ method: 'GET', url: '/api/v1/admin/holiday-status' });
    expect(res.statusCode).toBe(403);
    await closed.close();
  });

  it('缺 Key 时返回 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/holiday-status' });
    expect(res.statusCode).toBe(401);
  });

  it('状态接口返回各年的来源', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/holiday-status',
      headers: { 'x-api-key': 'admin-key' },
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json().data.years)).toBe(true);
  });

  it('灌入公告原文后，法定与补班数据落库', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/holiday-import',
      headers: { 'x-api-key': 'admin-key', 'content-type': 'application/json' },
      payload: { year: 2026, text: NOTICE_2026, sourceUrl: 'https://www.gov.cn/example.htm' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.daysWritten).toBe(365);
    expect(res.json().data.holidays).toHaveLength(7);
    expect(res.json().data.makeupWork).toHaveLength(6);

    // 灌入后状态接口应显示为「国务院公告」
    const status = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/holiday-status',
      headers: { 'x-api-key': 'admin-key' },
    });
    const years = status.json().data.years as Array<{
      year: number;
      source: string;
      makeupWorkdays: number;
    }>;
    const row = years.find((y) => y.year === 2026);
    expect(row?.source).toBe('official');
    expect(row?.makeupWorkdays).toBe(6);
  });

  it('补班日按公告章节归属到对应假期：9/20 属于国庆节而不是更近的中秋节', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/holidays?year=2026' });
    expect(res.statusCode).toBe(200);
    const holidays = res.json().data.holidays as Array<{
      name: string;
      hasMakeupWork: boolean;
    }>;
    const nationalDay = holidays.find((h) => h.name === '国庆节');
    const midAutumn = holidays.find((h) => h.name === '中秋节');
    expect(nationalDay?.hasMakeupWork).toBe(true);
    expect(midAutumn?.hasMakeupWork).toBe(false);
  });

  it('导入公告后，已缓存的公开读接口立即反映新数据', async () => {
    // 先用全新年份填缓存：读一次（此时库里没有，由规则引擎兜底返回 computed），再导入公告，
    // 若写库不刷进程缓存，第二次读到的仍是导入前的旧结果。
    const year = 2028;
    const before = await app.inject({ method: 'GET', url: `/api/v1/days?year=${year}` });
    expect(before.statusCode).toBe(200);
    expect(before.json().data).toHaveLength(366); // 2028 是闰年
    expect(before.json().data.some((d: { source: string }) => d.source === 'official')).toBe(false);

    const importRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/holiday-import',
      headers: { 'x-api-key': 'admin-key', 'content-type': 'application/json' },
      payload: { year, text: NOTICE_2026, sourceUrl: 'https://www.gov.cn/example.htm' },
    });
    expect(importRes.statusCode).toBe(200);

    const after = await app.inject({ method: 'GET', url: `/api/v1/days?year=${year}` });
    expect(after.json().data.length).toBeGreaterThan(0);
    // 公告区间外的日子仍是 computed（规则引擎兜底），区间内才是 official；
    // 关键回归点是「导入后缓存被刷新，能看到新写入的公告数据」。
    const rows = after.json().data as Array<{ source: string; sourceUrl: string | null }>;
    expect(rows.some((d) => d.source === 'official')).toBe(true);
    expect(rows.filter((d) => d.source === 'official').every((d) => d.sourceUrl?.includes('gov.cn'))).toBe(true);
  });

  it('后台关闭 gov.cn 自动抓取后，刷新接口拒绝执行', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'admin-gov-off-'));
    const closed = await buildServer(join(dir, 'test.db'), { apiKeys: [{ key: 'admin-key' }] });
    const init = await closed.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'admin',
        email: 'admin@example.com',
        password: 'password123',
        govCnEnabled: false,
      },
    });
    expect(init.statusCode).toBe(201);
    const off = await closed.inject({
      method: 'POST',
      url: '/api/v1/admin/holiday-refresh',
      headers: { 'x-api-key': 'admin-key', 'content-type': 'application/json' },
      payload: { year: 2026 },
    });
    expect(off.statusCode).toBe(403);
    expect(off.json().error.code).toBe('GOV_CN_DISABLED');
    await closed.close();
  });

  it('无效 days 查询参数返回 400 而不是 500', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days?year=not-a-year' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_QUERY');
  });

  it('/days 支持 from/to 区间查询', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/days?from=2026-10-01&to=2026-10-07',
    });
    expect(res.statusCode).toBe(200);
    const dates = res.json().data.map((d: { date: string }) => d.date);
    expect(dates).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
    ]);
  });

  it('区间参数只给一个或顺序颠倒时返回 400', async () => {
    const onlyFrom = await app.inject({ method: 'GET', url: '/api/v1/days?from=2026-10-01' });
    expect(onlyFrom.statusCode).toBe(400);
    const reversed = await app.inject({
      method: 'GET',
      url: '/api/v1/days?from=2026-10-07&to=2026-10-01',
    });
    expect(reversed.statusCode).toBe(400);
  });

  it('原文太短会被拒绝，不写坏数据', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/holiday-import',
      headers: { 'x-api-key': 'admin-key', 'content-type': 'application/json' },
      payload: { year: 2027, text: '太短' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('合并时不把调休补班日算进假期区段', () => {
    const holidays = aggregateHolidays([
      {
        date: '2026-10-01', year: 2026, isLegalHoliday: true, isObservedOff: false,
        isMakeupWork: false, holidayName: '国庆节', dayType: 'legal', payMultiplier: 3,
        source: 'official', sourceUrl: null, notes: null,
      },
      {
        date: '2026-10-02', year: 2026, isLegalHoliday: false, isObservedOff: true,
        isMakeupWork: false, holidayName: '国庆节', dayType: 'rest', payMultiplier: 2,
        source: 'official', sourceUrl: null, notes: null,
      },
      {
        date: '2026-10-10', year: 2026, isLegalHoliday: false, isObservedOff: false,
        isMakeupWork: true, holidayName: null, dayType: 'work', payMultiplier: 1,
        source: 'official', sourceUrl: null, notes: null,
      },
    ]);
    expect(holidays).toHaveLength(1);
    expect(holidays[0]).toMatchObject({ name: '国庆节', start: '2026-10-01', end: '2026-10-02', days: 2, legalDays: 1 });
    // 10-10 的补班日落在国庆区间附近（15 天窗口内），应把该段假期标为「有调休补班」。
    expect(holidays[0]?.hasMakeupWork).toBe(true);
  });

  it('补班日只标记最近的那段假期，不误伤其他假期', () => {
    const day = (
      date: string,
      name: string,
      kind: 'legal' | 'rest',
    ): {
      date: string; year: number; isLegalHoliday: boolean; isObservedOff: boolean;
      isMakeupWork: boolean; holidayName: string; dayType: 'legal' | 'rest';
      payMultiplier: number; source: 'official'; sourceUrl: null; notes: null;
    } => ({
      date, year: 2026, isLegalHoliday: kind === 'legal', isObservedOff: kind === 'rest',
      isMakeupWork: false, holidayName: name, dayType: kind,
      payMultiplier: kind === 'legal' ? 3 : 2, source: 'official', sourceUrl: null, notes: null,
    });
    const holidays = aggregateHolidays([
      day('2026-05-01', '劳动节', 'legal'),
      day('2026-05-02', '劳动节', 'legal'),
      day('2026-05-09', '劳动节', 'rest'), // 假补班日占位（不是补班，只是休息）
      day('2026-06-19', '端午节', 'legal'),
      {
        ...day('2026-06-27', '端午节', 'rest'),
        dayType: 'work', isLegalHoliday: false, isObservedOff: false,
        isMakeupWork: true, holidayName: null, payMultiplier: 1,
      },
    ]);
    const labour = holidays.find((h) => h.name === '劳动节');
    const dragon = holidays.find((h) => h.name === '端午节');
    expect(labour?.hasMakeupWork).toBe(false);
    expect(dragon?.hasMakeupWork).toBe(true);
  });

  it('解析不出足够假期时拒绝写入', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/holiday-import',
      headers: { 'x-api-key': 'admin-key', 'content-type': 'application/json' },
      payload: { year: 2027, text: '这是一段没有任何假期信息的文字，长度足够通过长度校验，但解析不出东西。' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('NOTICE_INVALID');
  });
});
