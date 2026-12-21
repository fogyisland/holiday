import { openDatabaseWithHandle, type DataStore } from '@holiday/db';
import { createMysqlBackend, isMysqlBackend } from './backend.js';

/**
 * 数据库句柄管理。
 *
 * - 生产环境默认使用 MySQL（只要配置了 `MYSQL_URL` / `MYSQL_HOST`，或显式 `DB_BACKEND=mysql`）；
 * - 测试 / 离线环境（未配置 MySQL 环境变量，或显式 `DB_BACKEND=sqlite`）回退到 SQLite；
 * - 每个 SQLite 路径一份句柄，用引用计数管理生命周期。
 */
export interface DbHandle {
  store: DataStore;
  kind: 'mysql' | 'sqlite';
  /** 缓存作用域标识（MySQL 用连接标识，SQLite 用路径）。 */
  scope: string;
  close: () => Promise<void>;
}

type RawSqliteHandle = ReturnType<typeof openDatabaseWithHandle>['handle'];
type SqliteQueries = ReturnType<typeof openDatabaseWithHandle>['queries'];

interface SqliteEntry {
  raw: RawSqliteHandle;
  queries: SqliteQueries;
  count: number;
}

const sqliteHandles = new Map<string, SqliteEntry>();

/** 把同步的 better-sqlite3 查询对象包装成与 MySQL 相同的异步接口。 */
function wrapSqlite(queries: SqliteQueries, raw: RawSqliteHandle): DataStore {
  const wrapped: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(queries)) {
    if (typeof value !== 'function') continue;
    if (name === 'transaction') continue;
    wrapped[name] = (...args: unknown[]) =>
      Promise.resolve((value as (...a: unknown[]) => unknown).apply(queries, args));
  }
  // 事务：手动 BEGIN/COMMIT/ROLLBACK，支持 async 回调，语义与 MySQL 事务一致。
  wrapped.transaction = async <T>(fn: () => Promise<T>): Promise<T> => {
    raw.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn();
      raw.exec('COMMIT');
      return result;
    } catch (error) {
      raw.exec('ROLLBACK');
      throw error;
    }
  };
  // 生命周期由 sqliteHandles 的引用计数管理。
  wrapped.close = async () => {};
  return wrapped as unknown as DataStore;
}

function acquireSqlite(dbPath: string): DbHandle {
  let entry = sqliteHandles.get(dbPath);
  if (!entry) {
    const { handle: raw, queries } = openDatabaseWithHandle(dbPath);
    entry = { raw, queries, count: 0 };
    sqliteHandles.set(dbPath, entry);
  }
  entry.count += 1;
  const current = entry;
  return {
    store: wrapSqlite(current.queries, current.raw),
    kind: 'sqlite',
    scope: dbPath,
    close: async () => {
      const existing = sqliteHandles.get(dbPath);
      if (!existing) return;
      existing.count -= 1;
      if (existing.count <= 0) {
        sqliteHandles.delete(dbPath);
        try {
          existing.raw.close();
        } catch {
          // 忽略重复关闭
        }
      }
    },
  };
}

/**
 * 解析应使用哪种后端：
 * - 显式 `DB_BACKEND=sqlite` → SQLite；
 * - 显式 `DB_BACKEND=mysql` 或配置了 `MYSQL_URL` / `MYSQL_HOST` → MySQL；
 * - 否则 → SQLite（测试默认）。
 */
export function shouldUseMysql(env: NodeJS.ProcessEnv = process.env): boolean {
  const explicit = env.DB_BACKEND?.trim().toLowerCase();
  if (explicit === 'sqlite') return false;
  if (explicit === 'mysql') return true;
  return Boolean(env.MYSQL_URL || env.MYSQL_HOST);
}

/** 获取数据存储：MySQL 优先，未配置时回退 SQLite。 */
export async function acquireStore(dbPath: string, env: NodeJS.ProcessEnv = process.env): Promise<DbHandle> {
  if (shouldUseMysql(env)) {
    const backend = await createMysqlBackend(env);
    const scope = `mysql:${env.MYSQL_URL ?? `${env.MYSQL_HOST}:${env.MYSQL_PORT ?? 3306}/${env.MYSQL_DATABASE ?? 'holiday'}`}`;
    return {
      store: backend.queries as unknown as DataStore,
      kind: 'mysql',
      scope,
      close: async () => {
        await backend.close();
      },
    };
  }
  return acquireSqlite(dbPath);
}

/** 判断当前配置是否启用 MySQL 后端（供状态接口展示）。 */
export function isMysqlBackendActive(env: NodeJS.ProcessEnv = process.env): boolean {
  return isMysqlBackend(env) || shouldUseMysql(env);
}
