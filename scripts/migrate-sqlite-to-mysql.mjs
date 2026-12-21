#!/usr/bin/env node
/**
 * SQLite → MySQL 全量数据转写脚本。
 *
 * 用法：
 *   node scripts/migrate-sqlite-to-mysql.mjs
 *   node scripts/migrate-sqlite-to-mysql.mjs --sqlite data/holiday.db --mysql-url mysql://root:pwd@127.0.0.1:3306/holiday
 *
 * 环境变量：
 *   SQLITE_PATH（默认 data/holiday.db）
 *   MYSQL_URL 或 MYSQL_HOST / MYSQL_PORT / MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE
 *
 * 步骤：
 *   1. 在目标 MySQL 库上执行 schema.mysql.sql 建表；
 *   2. 写入默认静态种子（星座/节日元数据/养老金基数，已存在不覆盖）；
 *   3. 按外键顺序把 SQLite 中所有业务表数据 UPSERT 到 MySQL；
 *   4. 逐表核对行数并输出报告。
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  createMysqlPool,
  createMysqlQueries,
  mysqlConfigFromEnv,
  runMysqlMigrations,
  seedMysql,
  migrateSqliteToMysql,
  MIGRATION_TABLES,
} from '../packages/db/dist/index.js';

const require = createRequire(import.meta.url);

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = 'true';
    }
  }
  return args;
}

async function main() {
  // 自动加载仓库根 .env（若存在），方便直接运行脚本。
  try {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const envPath = join(root, '.env');
    if (existsSync(envPath)) process.loadEnvFile(envPath);
  } catch {
    // 忽略
  }
  const args = parseArgs(process.argv.slice(2));
  const sqlitePath = resolve(args.sqlite ?? process.env.SQLITE_PATH ?? 'data/holiday.db');
  const env = { ...process.env };
  if (args['mysql-url']) env.MYSQL_URL = args['mysql-url'];

  if (!existsSync(sqlitePath)) {
    console.error(`[migrate] SQLite 文件不存在：${sqlitePath}`);
    process.exit(1);
  }
  if (!env.MYSQL_URL && !env.MYSQL_HOST) {
    console.error('[migrate] 需要配置 MYSQL_URL 或 MYSQL_HOST（或用 --mysql-url 传入）');
    process.exit(1);
  }

  console.log(`[migrate] SQLite 源：${sqlitePath}`);
  const pool = await createMysqlPool(mysqlConfigFromEnv(env));
  try {
    await pool.query('SELECT 1');
    console.log('[migrate] MySQL 连接成功，执行建表脚本...');
    await runMysqlMigrations(pool);
    await seedMysql(pool);

    console.log('[migrate] 开始转写数据...');
    const report = await migrateSqliteToMysql(sqlitePath, pool);
    console.log('[migrate] 转写完成：');
    for (const table of MIGRATION_TABLES) {
      console.log(`  - ${table}: ${report.tables[table] ?? 0} 行`);
    }
    console.log(`[migrate] 合计 ${report.total} 行`);

    // 逐表核对 MySQL 行数
    console.log('[migrate] MySQL 行数核对：');
    const db = createMysqlQueries(pool);
    for (const table of MIGRATION_TABLES) {
      const [rows] = await pool.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
      const count = Number((rows ?? [])[0]?.c ?? 0);
      console.log(`  - ${table}: ${count} 行`);
    }
    void db;
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[migrate] 失败：', err);
  process.exit(1);
});
