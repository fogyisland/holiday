import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function runMigrations(db: Database.Database): void {
  const sqlPath = join(__dirname, 'schema.sql');
  let sql: string;
  try {
    sql = readFileSync(sqlPath, 'utf-8');
  } catch {
    sql = readFileSync(join(__dirname, '..', 'src', 'schema.sql'), 'utf-8');
  }
  db.exec(sql);
}