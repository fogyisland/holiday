import {
  createMysqlPool,
  createMysqlQueries,
  mysqlConfigFromEnv,
  openDatabaseWithHandle,
  runMysqlMigrations,
  seedMysql,
  type DataStore,
  type MysqlPoolLike,
} from '@holiday/db';
import type { Day, Almanac, Horoscope } from '@holiday/shared';

/** 会覆盖已有官方/人工数据的高风险来源。 */
const PROTECTED_SOURCES = ['official', 'manual'];

export interface PersistYearOptions {
  source: 'computed' | 'official' | 'manual';
  allowComputedOverwrite?: boolean;
  /** 强制使用 MySQL（默认按 MYSQL_URL / MYSQL_HOST 自动判断）。 */
  useMysql?: boolean;
}

export interface PersistTarget {
  store: DataStore;
  kind: 'mysql' | 'sqlite';
  close: () => Promise<void>;
}

/** 按环境变量决定采集写入目标：配置了 MySQL 就用 MySQL，否则 SQLite。 */
export async function openPersistTarget(
  dbPath: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<PersistTarget> {
  const explicit = env.DB_BACKEND?.trim().toLowerCase();
  const useMysql = explicit === 'mysql' || (explicit !== 'sqlite' && Boolean(env.MYSQL_URL || env.MYSQL_HOST));
  if (useMysql) {
    const pool: MysqlPoolLike = await createMysqlPool(mysqlConfigFromEnv(env));
    try {
      await pool.query('SELECT 1');
      await runMysqlMigrations(pool);
      await seedMysql(pool);
      return {
        store: createMysqlQueries(pool),
        kind: 'mysql',
        close: async () => {
          await pool.end();
        },
      };
    } catch (error) {
      await pool.end().catch(() => undefined);
      throw error;
    }
  }
  const { queries, handle } = openDatabaseWithHandle(dbPath);
  const wrapped: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(queries)) {
    if (typeof value !== 'function') continue;
    if (name === 'transaction') continue;
    wrapped[name] = (...args: unknown[]) =>
      Promise.resolve((value as (...a: unknown[]) => unknown).apply(queries, args));
  }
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
  return {
    store: wrapped as unknown as DataStore,
    kind: 'sqlite',
    close: async () => {
      try {
        handle.close();
      } catch {
        // 已关闭
      }
    },
  };
}

/**
 * 把一整年的 days / almanac / horoscope 在**单个事务**里写完（MySQL 或 SQLite）。
 */
export async function persistYear(
  dbPath: string,
  payload: { days: Day[]; almanac: Almanac[]; horoscope: Horoscope[] },
  options: PersistYearOptions,
): Promise<{ daysWritten: boolean; skippedReason: string | null }> {
  const target = await openPersistTarget(dbPath, {
    ...process.env,
    ...(options.useMysql === undefined ? {} : { DB_BACKEND: options.useMysql ? 'mysql' : 'sqlite' }),
  });
  try {
    let skippedReason: string | null = null;
    if (options.source === 'computed' && !options.allowComputedOverwrite) {
      const year = payload.days[0]?.year;
      const existing = year ? await target.store.getYearSources(year) : [];
      const protectedSources = existing.filter((s) => PROTECTED_SOURCES.includes(s));
      if (protectedSources.length > 0) {
        skippedReason = `已存在 ${protectedSources.join('/')} 数据，不降级为 computed`;
      }
    }

    await target.store.transaction(async () => {
      if (!skippedReason) {
        for (const d of payload.days) await target.store.upsertDay(d);
      }
      for (const a of payload.almanac) await target.store.upsertAlmanac(a);
      for (const h of payload.horoscope) await target.store.upsertHoroscope(h);
    });

    return { daysWritten: skippedReason === null, skippedReason };
  } finally {
    await target.close();
  }
}

export async function persistDays(dbPath: string, days: Day[]): Promise<void> {
  const target = await openPersistTarget(dbPath);
  try {
    await target.store.transaction(async () => {
      for (const d of days) await target.store.upsertDay(d);
    });
  } finally {
    await target.close();
  }
}

export async function persistAlmanac(dbPath: string, rows: Almanac[]): Promise<void> {
  const target = await openPersistTarget(dbPath);
  try {
    await target.store.transaction(async () => {
      for (const a of rows) await target.store.upsertAlmanac(a);
    });
  } finally {
    await target.close();
  }
}

export async function persistHoroscope(dbPath: string, rows: Horoscope[]): Promise<void> {
  const target = await openPersistTarget(dbPath);
  try {
    await target.store.transaction(async () => {
      for (const h of rows) await target.store.upsertHoroscope(h);
    });
  } finally {
    await target.close();
  }
}
