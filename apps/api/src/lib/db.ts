import { openDatabase } from '@holiday/db';
import type { DB } from '@holiday/db';

let _db: DB | null = null;

export function getDb(dbPath: string): DB {
  if (!_db) _db = openDatabase(dbPath);
  return _db;
}