import { describe, expect, it } from 'vitest';
import { createMysqlQueries, toMysqlDatetime } from '../src/mysql.js';

/** 最小 pool stub：验证 SQL 参数化、行映射与事务边界，不需要真实 MySQL。 */
function poolStub() {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const pool = {
    async query(sql: string, params: unknown[] = []) {
      calls.push({ sql, params });
      if (sql === 'SELECT COUNT(*) AS count FROM users') return [[{ count: 3 }], []];
      if (sql.includes('FROM days WHERE date >= ?')) {
        return [[{
          date: '2026-10-01', year: 2026, is_legal_holiday: 1, is_observed_off: 0,
          is_makeup_work: 0, holiday_name: '国庆节', day_type: 'legal', pay_multiplier: 3,
          source: 'official', source_url: 'https://www.gov.cn/x', notes: null,
        }], []];
      }
      if (sql === 'SELECT DISTINCT source FROM days WHERE year = ?') return [[{ source: 'official' }], []];
      if (sql.includes('FROM almanac WHERE date >= ?')) {
        return [[{
          date: '2026-10-01', lunar_year: '丙午', lunar_month: 8, lunar_day: 21,
          month_zh: '八月', day_zh: '廿一', ganzhi_year: '丙午', ganzhi_month: '丁酉',
          ganzhi_day: '戊申', yi: '["祭祀"]', ji: '["嫁娶"]', chong: '冲虎煞南',
          xingxiu: '心宿', jishen: '[]', xiongshen: '[]', cai_shen: '正南',
          xi_shen: '东南', fu_shen: '东北', pengzu: '{"gan":"甲不开仓","zhi":"辰不哭泣"}',
          source: 'computed',
        }], []];
      }
      if (sql.includes('FROM horoscope WHERE date = ?')) {
        return [[{
          date: '2026-10-01', sign: 'aries', overall: 4, love: 3, career: 4,
          wealth: 5, health: 4, overall_text: '不错', love_text: null,
          career_text: null, wealth_text: null, health_text: null,
          lucky_color: '橙色', lucky_number: 7, source: 'computed',
        }], []];
      }
      if (sql.includes('is_legal_holiday = 1')) {
        return [[{
          date: '2026-10-01', year: 2026, is_legal_holiday: 1, is_observed_off: 0,
          is_makeup_work: 0, holiday_name: '国庆节', day_type: 'legal', pay_multiplier: 3,
          source: 'official', source_url: null, notes: null,
        }], []];
      }
      return [[], []];
    },
    async end() {},
  };
  return { pool, calls };
}

describe('MySQL query adapter', () => {
  it('maps range rows to the shared Day shape', async () => {
    const { pool } = poolStub();
    const db = createMysqlQueries(pool);
    const days = await db.getDaysRange('2026-10-01', '2026-10-07');
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({
      date: '2026-10-01', isLegalHoliday: true, dayType: 'legal', payMultiplier: 3,
      source: 'official', sourceUrl: 'https://www.gov.cn/x',
    });
  });

  it('uses parameterized range queries', async () => {
    const { pool, calls } = poolStub();
    const db = createMysqlQueries(pool);
    await db.getDaysRange('2026-01-01', '2026-01-31');
    expect(calls[0]?.params).toEqual(['2026-01-01', '2026-01-31']);
    expect(calls[0]?.sql).toContain('WHERE date >= ? AND date <= ?');
  });

  it('claimInitialization 正确读取 mysql2 UPDATE 返回的 affectedRows 对象', async () => {
    let updateAffected = 1;
    const pool = {
      async query(sql: string) {
        if (sql.includes('UPDATE system_settings')) {
          return [{ affectedRows: updateAffected, warningStatus: 0 }, []];
        }
        return [{ affectedRows: 0 }, []];
      },
      async end() {},
    };
    const db = createMysqlQueries(pool);
    expect(await db.claimInitialization('system-init')).toBe(true);
    updateAffected = 0;
    expect(await db.claimInitialization('system-init')).toBe(false);
  });

  it('commits a successful transaction and rolls back on failure', async () => {
    const { pool, calls } = poolStub();
    const db = createMysqlQueries(pool);
    await db.transaction(async () => undefined);
    expect(calls.map((c) => c.sql)).toEqual(['START TRANSACTION', 'COMMIT']);

    calls.length = 0;
    await expect(db.transaction(async () => {
      throw new Error('write failed');
    })).rejects.toThrow('write failed');
    expect(calls.map((c) => c.sql)).toEqual(['START TRANSACTION', 'ROLLBACK']);
  });

  it('runs transaction on a dedicated pooled connection when available', async () => {
    const poolCalls: string[] = [];
    const connCalls: string[] = [];
    let released = false;
    const pool = {
      async query(sql: string) { poolCalls.push(sql); return [[], []]; },
      async getConnection() {
        return {
          async query(sql: string) { connCalls.push(sql); return [[], []]; },
          release() { released = true; },
        };
      },
      async end() {},
    };
    const db = createMysqlQueries(pool);
    await db.transaction(async () => {
      await db.upsertDay({
        date: '2026-10-01', year: 2026, isLegalHoliday: true, isObservedOff: false,
        isMakeupWork: false, holidayName: '国庆节', dayType: 'legal', payMultiplier: 3,
        source: 'official', sourceUrl: null, notes: null,
      });
    });
    expect(connCalls[0]).toBe('START TRANSACTION');
    expect(connCalls[connCalls.length - 1]).toBe('COMMIT');
    expect(connCalls.some((sql) => sql.includes('INSERT INTO days'))).toBe(true);
    expect(poolCalls).toEqual([]);
    expect(released).toBe(true);
  });

  it('reads source protection information', async () => {
    const { pool } = poolStub();
    const db = createMysqlQueries(pool);
    expect(await db.getYearSources(2026)).toEqual(['official']);
    expect(await db.countUsers()).toBe(3);
  });

  it('supports range almanac, per-date horoscopes, next legal holiday, and holidays meta upsert', async () => {
    const { pool, calls } = poolStub();
    const db = createMysqlQueries(pool);
    const almanac = await db.getAlmanacRange('2026-10-01', '2026-10-07');
    expect(almanac).toHaveLength(1);
    expect(almanac[0]?.yi).toEqual(['祭祀']);
    const horoscopes = await db.getHoroscopesByDate('2026-10-01');
    expect(horoscopes[0]?.sign).toBe('aries');
    const next = await db.getNextLegalHoliday('2026-09-30');
    expect(next?.date).toBe('2026-10-01');
    await db.upsertHolidaysMeta({
      id: 'guoqing', nameZh: '国庆节', nameEn: null, description: null, origin: null,
      customs: ['放假'], taboos: [], food: null, greeting: null,
    });
    expect(calls.some((c) => c.sql.includes('INSERT INTO holidays_meta'))).toBe(true);
  });

  it('converts mysql2 Date objects to ISO strings', async () => {
    const pool = {
      async query() {
        return [[{
          id: 'u1', username: 'alice', email: 'a@example.com', password_hash: 'x',
          role: 'user', status: 'active',
          created_at: new Date('2026-10-01T00:00:00.000Z'), last_login_at: null,
        }], []];
      },
      async end() {},
    };
    const db = createMysqlQueries(pool);
    const user = await db.getUserById('u1');
    expect(user?.createdAt).toBe('2026-10-01T00:00:00.000Z');
  });

  it('normalizes ISO timestamps to MySQL DATETIME before writing sessions', async () => {
    // MySQL 严格模式会拒绝 '2026-12-21T08:00:00.000Z' 这种带 T/Z 的 ISO 串
    // （ER_TRUNCATED_WRONG_VALUE），会话与 Token 写入必须先用本地时间格式。
    const calls: Array<{ sql: string; params: unknown[] }> = [];
    const pool = {
      async query(sql: string, params: unknown[] = []) {
        calls.push({ sql, params });
        if (sql.includes('FROM api_tokens t JOIN users')) {
          return [[{
            id: 't1', token_prefix: 'p', user_id: 'u1', username: 'alice',
            application_id: null, kind: 'api', name: 'n', rate_limit: 600,
            status: 'active', created_at: new Date('2026-10-01T00:00:00.000Z'),
            last_used_at: null, expires_at: null,
          }], []];
        }
        return [[], []];
      },
      async end() {},
    };
    const db = createMysqlQueries(pool);
    const iso = new Date(Date.now() + 7 * 86400_000).toISOString();
    await db.createSession('tok', 'u1', iso);
    const sessionParams = calls[0]?.params ?? [];
    expect(sessionParams[2]).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(sessionParams[2]).not.toContain('T');
    expect(toMysqlDatetime('2026-12-21T08:17:43.072Z')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(toMysqlDatetime(null)).toBeNull();
    await db.createApiToken({
      id: 't1', tokenHash: 'h', tokenPrefix: 'p', userId: 'u1', applicationId: null,
      kind: 'api', name: 'n', rateLimit: 600, expiresAt: iso,
    });
    const tokenInsert = calls.find((c) => c.sql.startsWith('INSERT INTO api_tokens'));
    const tokenParams = tokenInsert?.params ?? [];
    expect(tokenParams[tokenParams.length - 1]).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  it('keeps concurrent transactions on their own connections (no shared tx state)', async () => {
    const connSql: Record<string, string[]> = { a: [], b: [] };
    let opened = 0;
    const pool = {
      async query() { return [[], []]; },
      async getConnection() {
        const name = opened++ === 0 ? 'a' : 'b';
        return {
          async query(sql: string) { connSql[name]!.push(sql); return [[], []]; },
          release() {},
        };
      },
      async end() {},
    };
    const db = createMysqlQueries(pool);
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let firstDone!: () => void;
    const firstDonePromise = new Promise<void>((resolve) => { firstDone = resolve; });
    const first = db.transaction(async () => {
      await firstGate;
      await db.upsertDay({
        date: '2026-10-01', year: 2026, isLegalHoliday: true, isObservedOff: false,
        isMakeupWork: false, holidayName: '国庆节', dayType: 'legal', payMultiplier: 3,
        source: 'official', sourceUrl: null, notes: null,
      });
      firstDone();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = db.transaction(async () => {
      await db.upsertDay({
        date: '2026-10-02', year: 2026, isLegalHoliday: false, isObservedOff: true,
        isMakeupWork: false, holidayName: '国庆节', dayType: 'rest', payMultiplier: 2,
        source: 'official', sourceUrl: null, notes: null,
      });
    });
    await second;
    releaseFirst();
    await first;
    await firstDonePromise;
    // 第一个事务的写入必须留在自己的连接 a 上，不能被第二个事务的连接 b 截走。
    expect(connSql.a!.some((sql) => sql.includes('INSERT INTO days'))).toBe(true);
    expect(connSql.b!.some((sql) => sql.includes('INSERT INTO days'))).toBe(true);
    expect(connSql.a![connSql.a!.length - 1]).toBe('COMMIT');
    expect(connSql.b![connSql.b!.length - 1]).toBe('COMMIT');
  });
});
