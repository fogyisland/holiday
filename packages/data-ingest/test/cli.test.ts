import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ingestYear } from '../src/index.js';
import { openDatabase } from '@holiday/db';

describe('ingestYear', () => {
  it('ingests 2026 fully into a fresh DB', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ingest-'));
    const dbPath = join(dir, 'holiday.db');
    const result = await ingestYear(2026, dbPath);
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
});