import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { runMigrations } from './migrations.js';
import { createQueries } from './queries.js';
import { seedZodiacSigns } from './seed.js';

export type DB = ReturnType<typeof createQueries>;
export type RawDB = Database.Database;

export function openDatabase(path: string): DB {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = 20000');
  runMigrations(db);
  seedZodiacSigns(db);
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
  handle.pragma('journal_mode = WAL');
  handle.pragma('synchronous = NORMAL');
  handle.pragma('cache_size = 20000');
  runMigrations(handle);
  seedZodiacSigns(handle);
  const queries = createQueries(handle);
  return { queries, handle };
}

export * from './queries.js';