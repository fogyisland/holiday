import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { ingestYear } from '../src/index.js';
import { openDatabase } from '@holiday/db';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

/** 不依赖网络的公告抓取桩。 */
const noNotice = async () => null;

describe('ingestYear', () => {
  it('ingests 2026 fully into a fresh DB', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ingest-'));
    const dbPath = join(dir, 'holiday.db');
    // 注入固定公告，不依赖网络——测试要能离线跑。
    const result = await ingestYear(2026, dbPath, { fetchNotice: noNotice });
    expect(result.days).toBe(365);
    expect(result.almanac).toBe(365);
    expect(result.horoscope).toBe(365 * 12);
    expect(result.source).toBe('computed');

    const db = openDatabase(dbPath);
    try {
      const sample = db.getDayByDate('2026-01-01');
      expect(sample?.dayType).toBe('legal');
      const horoscopes = db.getHoroscope('2026-08-10', 'aries');
      expect(horoscopes).not.toBeNull();
    } finally {
      db.close();
    }
  }, 30_000);

  it('applies an official notice when one is available', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ingest-official-'));
    const dbPath = join(dir, 'holiday.db');
    const notice = parseNoticeText(
      '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。10月10日（周六）上班。',
      2026,
    );

    const result = await ingestYear(2026, dbPath, {
      fetchNotice: async () => ({ notice, sourceUrl: 'https://www.gov.cn/x.htm' }),
    });
    expect(result.source).toBe('official');
    expect(result.sourceUrl).toBe('https://www.gov.cn/x.htm');

    const db = openDatabase(dbPath);
    try {
      const legal = db.getDayByDate('2026-10-01');
      expect(legal?.dayType).toBe('legal');
      expect(legal?.source).toBe('official');
      expect(legal?.sourceUrl).toBe('https://www.gov.cn/x.htm');

      const rest = db.getDayByDate('2026-10-05');
      expect(rest?.dayType).toBe('rest');
      expect(rest?.isObservedOff).toBe(true);

      const makeup = db.getDayByDate('2026-10-10');
      expect(makeup?.dayType).toBe('work');
      expect(makeup?.isMakeupWork).toBe(true);
    } finally {
      db.close();
    }
  }, 30_000);

  it('does NOT downgrade existing official data when the fetch falls back to computed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ingest-protect-'));
    const dbPath = join(dir, 'holiday.db');
    const notice = parseNoticeText(
      '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。',
      2026,
    );
    await ingestYear(2026, dbPath, {
      fetchNotice: async () => ({ notice, sourceUrl: 'https://www.gov.cn/x.htm' }),
    });

    // 模拟「网络抽风，检索不到公告」：此时绝不能把已有的官方数据冲成 computed。
    const second = await ingestYear(2026, dbPath, { fetchNotice: noNotice });
    expect(second.source).toBe('computed');
    expect(second.daysWritten).toBe(false);
    expect(second.skippedReason).toContain('official');

    const db = openDatabase(dbPath);
    try {
      const day = db.getDayByDate('2026-10-01');
      expect(day?.source).toBe('official');
      expect(day?.sourceUrl).toBe('https://www.gov.cn/x.htm');
    } finally {
      db.close();
    }
  }, 60_000);

  it('can be explicitly told to overwrite official data (allowComputedOverwrite)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ingest-force-'));
    const dbPath = join(dir, 'holiday.db');
    const notice = parseNoticeText(
      '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。',
      2026,
    );
    await ingestYear(2026, dbPath, {
      fetchNotice: async () => ({ notice, sourceUrl: 'https://www.gov.cn/x.htm' }),
    });
    const second = await ingestYear(2026, dbPath, {
      fetchNotice: noNotice,
      allowComputedOverwrite: true,
    });
    expect(second.daysWritten).toBe(true);
    const db = openDatabase(dbPath);
    try {
      expect(db.getDayByDate('2026-10-01')?.source).toBe('computed');
    } finally {
      db.close();
    }
  }, 60_000);

  it('writes all three tables in one transaction (no partial year on failure)', async () => {
    // 用一个字段不全的 schema 制造「中段写入失败」。
    // 若三表不共用事务，days 会先提交，留下只有 days 的「半截年」。
    const dir = mkdtempSync(join(tmpdir(), 'ingest-atomic-'));
    const dbPath = join(dir, 'holiday.db');
    const handle = new Database(dbPath);
    handle.exec(`CREATE TABLE days (date TEXT PRIMARY KEY)`);
    handle.exec(`CREATE TABLE almanac (date TEXT PRIMARY KEY)`);
    handle.exec(`CREATE TABLE horoscope (date TEXT PRIMARY KEY)`);
    handle.close();

    await expect(ingestYear(2026, dbPath, { fetchNotice: noNotice })).rejects.toThrow();

    const verify = new Database(dbPath, { readonly: true });
    // 全回滚：days 里也不能留下任何行。
    expect((verify.prepare('SELECT count(*) c FROM days').get() as { c: number }).c).toBe(0);
    verify.close();
  }, 60_000);
});
