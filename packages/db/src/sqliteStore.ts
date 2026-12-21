import { openDatabaseWithHandle } from './index.js';
import type { DB } from './index.js';
import type { createMysqlQueries } from './mysql.js';

/**
 * 统一的异步数据存储接口。
 *
 * 生产环境由 MySQL 实现（`createMysqlQueries`）；
 * 测试与离线兜底由 SQLite 适配器提供（`createSqliteStore`），
 * 把同步的 better-sqlite3 调用包成 Promise，接口与 MySQL 完全一致。
 */
export type DataStore = ReturnType<typeof createMysqlQueries>;

/** 把 better-sqlite3 的同步查询对象包装成与 MySQL 相同的异步接口。 */
export function createSqliteStore(dbPath: string): DataStore {
  const { queries, handle } = openDatabaseWithHandle(dbPath);
  const wrapped: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(queries)) {
    if (typeof value !== 'function') continue;
    if (name === 'transaction') continue;
    wrapped[name] = (...args: unknown[]) =>
      Promise.resolve((value as (...a: unknown[]) => unknown).apply(queries, args));
  }
  // 事务：手动 BEGIN/COMMIT/ROLLBACK，支持 async 回调，语义与 MySQL 事务一致。
  wrapped.transaction = async <T>(fn: () => Promise<T>): Promise<T> => {
    handle.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn();
      handle.exec('COMMIT');
      return result;
    } catch (error) {
      handle.exec('ROLLBACK');
      throw error;
    }
  };
  wrapped.close = async () => {
    handle.close();
  };
  return wrapped as unknown as DataStore;
}

/** 兼容旧调用：同步查询对象（仅供内部或迁移脚本使用）。 */
export type SyncDB = DB;
