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

export * from './queries.js';