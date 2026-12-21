import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { runMigrations } from './migrations.js';
import { createQueries } from './queries.js';
import { seedHolidaysMeta, seedPensionBases, seedZodiacSigns } from './seed.js';

export type DB = ReturnType<typeof createQueries>;
export type RawDB = Database.Database;

/**
 * 统一的连接初始化。
 *
 * `foreign_keys` 在 SQLite 里**默认是关闭的**（每连接独立），不显式打开的话
 * schema 里声明的外键与 `ON DELETE CASCADE` 全是装饰——sessions / api_tokens /
 * user_records 都能留下孤儿行。`busy_timeout` 则避免多进程读写时直接抛
 * SQLITE_BUSY（默认超时为 0）。
 */
function configure(handle: RawDB): void {
  handle.pragma('journal_mode = WAL');
  handle.pragma('synchronous = NORMAL');
  handle.pragma('cache_size = 20000');
  handle.pragma('foreign_keys = ON');
  handle.pragma('busy_timeout = 5000');
}

export function openDatabase(path: string): DB {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  configure(db);
  runMigrations(db);
  seedZodiacSigns(db);
  seedHolidaysMeta(db);
  seedPensionBases(db);
  return createQueries(db);
}

/**
 * Open a database and return both the typed query object AND the raw
 * better-sqlite3 handle. Use this when the caller needs access to
 * `handle.transaction(...)` (which lives on the raw Database, not the
 * queries object). The caller owns the handle and is responsible for
 * calling `handle.close()`.
 */
export function openDatabaseWithHandle(path: string): { queries: DB; handle: RawDB } {
  mkdirSync(dirname(path), { recursive: true });
  const handle = new Database(path);
  configure(handle);
  runMigrations(handle);
  seedZodiacSigns(handle);
  seedHolidaysMeta(handle);
  seedPensionBases(handle);
  const queries = createQueries(handle);
  return { queries, handle };
}

export * from './queries.js';
export * from './mysql.js';
export * from './sqliteStore.js';
export * from './mysqlMigrate.js';