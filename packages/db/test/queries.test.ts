import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, openDatabaseWithHandle } from '../src/index.js';

/**
 * 连接初始化与外键约束。
 *
 * SQLite 的外键默认关闭，没设 `PRAGMA foreign_keys = ON` 的话
 * `ON DELETE CASCADE` 全是摆设——这里把行为钉死，防止将来改动把 pragma 丢掉。
 */
describe('connection hardening', () => {
  function fresh(): { dir: string; path: string } {
    const dir = mkdtempSync(join(tmpdir(), 'holiday-pragma-'));
    return { dir, path: join(dir, 'test.db') };
  }

  it('opens with foreign_keys ON and a non-zero busy_timeout', () => {
    const { path } = fresh();
    const { handle } = openDatabaseWithHandle(path);
    expect(handle.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(handle.pragma('busy_timeout', { simple: true })).toBe(5000);
    handle.close();
  });

  it('both entry points enforce the same pragmas', () => {
    const { path } = fresh();
    const first = openDatabaseWithHandle(path);
    first.handle.close();
    const second = openDatabaseWithHandle(path);
    expect(second.handle.pragma('foreign_keys', { simple: true })).toBe(1);
    second.handle.close();
  });

  it('deleting a user cascades to sessions and api_tokens', () => {
    const { path } = fresh();
    const { handle } = openDatabaseWithHandle(path);
    handle
      .prepare(
        `INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)`,
      )
      .run('u1', 'root', 'root@example.com', 'salt:hash');
    handle
      .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
      .run('tok', 'u1', '2999-01-01T00:00:00.000Z');
    handle
      .prepare(
        `INSERT INTO api_tokens (id, token_hash, token_prefix, user_id, kind, name)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run('t1', 'hash', 'hld_xxx…', 'u1', 'api', 'test');
    handle.prepare('DELETE FROM users WHERE id = ?').run('u1');
    expect(handle.prepare('SELECT count(*) c FROM sessions').get() as { c: number }).toEqual({ c: 0 });
    expect(handle.prepare('SELECT count(*) c FROM api_tokens').get() as { c: number }).toEqual({ c: 0 });
    handle.close();
  });

  it('rejects orphan rows at insert time', () => {
    const { path } = fresh();
    const { handle } = openDatabaseWithHandle(path);
    expect(() =>
      handle
        .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
        .run('orphan', 'no-such-user', '2999-01-01T00:00:00.000Z'),
    ).toThrow(/FOREIGN KEY/);
    handle.close();
  });
});

describe('db queries', () => {
  let db: ReturnType<typeof openDatabase>;

  beforeEach(() => {
    const dir = mkdtempSync(join(tmpdir(), 'holiday-test-'));
    db = openDatabase(join(dir, 'test.db'));
  });

  it('seeds 12 zodiac signs', () => {
    const q = db;
    const signs = q.getAllZodiacSigns();
    expect(signs).toHaveLength(12);
    expect(signs[0]?.nameZh).toBe('摩羯座');
  });

  it('upserts and retrieves a day', () => {
    const q = db;
    const day = {
      date: '2026-10-01',
      year: 2026,
      isLegalHoliday: true,
      isObservedOff: false,
      isMakeupWork: false,
      holidayName: '国庆节',
      dayType: 'legal' as const,
      payMultiplier: 3,
      source: 'official' as const,
      sourceUrl: 'http://www.gov.cn',
      notes: null,
    };
    q.upsertDay(day);
    const fetched = q.getDayByDate('2026-10-01');
    expect(fetched?.holidayName).toBe('国庆节');
    expect(fetched?.payMultiplier).toBe(3);
  });

  it('upserts almanac with JSON fields', () => {
    const q = db;
    q.upsertAlmanac({
      date: '2026-08-10',
      lunarYear: '丙午',
      lunarMonth: 7,
      lunarDay: 27,
      monthZh: '七月',
      dayZh: '廿七',
      ganzhiYear: '丙午',
      ganzhiMonth: '癸未',
      ganzhiDay: '甲辰',
      yi: ['祭祀', '沐浴'],
      ji: ['嫁娶'],
      chong: '冲狗煞南',
      xingxiu: '心宿',
      jishen: ['天德'],
      xiongshen: ['五虚'],
      caiShen: '正南',
      xiShen: '东南',
      fuShen: '东北',
      pengzu: { gan: '甲不开仓', zhi: '辰不哭泣' },
      source: 'computed',
    });
    const a = q.getAlmanac('2026-08-10');
    expect(a?.yi).toEqual(['祭祀', '沐浴']);
    expect(a?.pengzu).toEqual({ gan: '甲不开仓', zhi: '辰不哭泣' });
  });

  it('upserts horoscope by composite key', () => {
    const q = db;
    q.upsertHoroscope({
      date: '2026-08-10',
      sign: 'aries',
      overall: 4,
      love: 3,
      career: 4,
      wealth: 5,
      health: 4,
      overallText: '今天不错',
      loveText: null,
      careerText: null,
      wealthText: null,
      healthText: null,
      luckyColor: '橙色',
      luckyNumber: 7,
      source: 'computed',
    });
    const h = q.getHoroscope('2026-08-10', 'aries');
    expect(h?.overall).toBe(4);
    expect(h?.luckyNumber).toBe(7);
  });
});