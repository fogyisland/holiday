import { createMysqlPool, createMysqlQueries, mysqlConfigFromEnv, runMysqlMigrations, seedMysql } from '@holiday/db';

/**
 * 生产 MySQL 数据后端。
 *
 * 默认启用：只要配置了 `MYSQL_URL` 或 `MYSQL_HOST`，或者显式 `DB_BACKEND=mysql`，
 * 就会创建连接池、执行建表迁移并写入默认静态种子数据（星座/节日元数据/养老金基数）。
 * 连接失败会直接抛出，不静默退回 SQLite。
 */
export async function createMysqlBackend(env: NodeJS.ProcessEnv = process.env) {
  if (!env.MYSQL_URL && !env.MYSQL_HOST) {
    throw new Error('启用 MySQL 后端需要配置 MYSQL_URL 或 MYSQL_HOST');
  }
  const pool = await createMysqlPool(mysqlConfigFromEnv(env));
  try {
    await pool.query('SELECT 1');
    await runMysqlMigrations(pool);
    await seedMysql(pool);
    return {
      kind: 'mysql' as const,
      pool,
      queries: createMysqlQueries(pool),
      async close() {
        await pool.end();
      },
    };
  } catch (error) {
    await pool.end().catch(() => undefined);
    throw error;
  }
}

export function isMysqlBackend(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DB_BACKEND?.trim().toLowerCase() === 'mysql';
}
