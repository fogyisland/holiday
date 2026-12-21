import { describe, expect, it } from 'vitest';
import { isMysqlBackend } from '../src/lib/backend.js';
import { shouldUseMysql } from '../src/lib/db.js';

describe('database backend selection', () => {
  it('recognizes explicit DB_BACKEND=mysql', () => {
    expect(isMysqlBackend({ DB_BACKEND: 'mysql' })).toBe(true);
    expect(isMysqlBackend({ DB_BACKEND: ' MYSQL ' })).toBe(true);
    expect(isMysqlBackend({ DB_BACKEND: 'sqlite' })).toBe(false);
    expect(isMysqlBackend({})).toBe(false);
  });

  it('defaults to MySQL whenever MYSQL_URL or MYSQL_HOST is configured', () => {
    expect(shouldUseMysql({ MYSQL_URL: 'mysql://u:p@127.0.0.1:3306/holiday' })).toBe(true);
    expect(shouldUseMysql({ MYSQL_HOST: '127.0.0.1' })).toBe(true);
    expect(shouldUseMysql({})).toBe(false);
  });

  it('honors explicit DB_BACKEND=sqlite even if MYSQL_* exists', () => {
    expect(shouldUseMysql({ DB_BACKEND: 'sqlite', MYSQL_URL: 'mysql://x' })).toBe(false);
    expect(shouldUseMysql({ DB_BACKEND: 'mysql' })).toBe(true);
  });
});
