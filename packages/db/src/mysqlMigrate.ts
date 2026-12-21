import Database from 'better-sqlite3';
import { toMysqlDatetime, type MysqlPoolLike } from './mysql.js';
import { PENSION_REGION_SEEDS } from '@holiday/shared';
import { HOLIDAYS_META, ZODIAC_SIGNS } from './seed.js';

/** 需要转写的表（按外键依赖顺序）。 */
export const MIGRATION_TABLES = [
  'users',
  'sessions',
  'token_applications',
  'api_tokens',
  'user_records',
  'leads',
  'system_settings',
  'audit_logs',
  'days',
  'almanac',
  'horoscope',
  'zodiac_signs',
  'holidays_meta',
  'pension_bases',
] as const;

/** 这些列在 MySQL 里是 JSON 类型，需要确保传字符串而非对象。 */
const JSON_COLUMNS: Record<string, ReadonlySet<string>> = {
  almanac: new Set(['yi', 'ji', 'jishen', 'xiongshen', 'pengzu']),
  holidays_meta: new Set(['customs', 'taboos']),
};

/** 这些列在 MySQL 里是 DATETIME 类型。 */
const DATETIME_COLUMNS: Record<string, ReadonlySet<string>> = {
  leads: new Set(['created_at']),
  users: new Set(['created_at', 'last_login_at']),
  sessions: new Set(['created_at', 'expires_at']),
  token_applications: new Set(['created_at', 'reviewed_at']),
  api_tokens: new Set(['created_at', 'last_used_at', 'expires_at']),
  user_records: new Set(['created_at']),
  audit_logs: new Set(['created_at']),
  days: new Set(['generated_at']),
  pension_bases: new Set(['updated_at']),
  system_settings: new Set(['updated_at']),
};

/** 把 ISO 或带毫秒的时间字符串规整成 MySQL DATETIME 可接受的 `YYYY-MM-DD HH:MM:SS`（本地时间）。 */
export function normalizeDatetime(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return toMysqlDatetime(value);
  if (typeof value !== 'string') return value;
  const converted = toMysqlDatetime(value);
  return converted ?? value;
}

/** 为 MySQL 写入默认静态种子数据（已存在则忽略）。 */
export async function seedMysql(pool: MysqlPoolLike): Promise<void> {
  for (const s of ZODIAC_SIGNS) {
    await pool.query(
      `INSERT IGNORE INTO zodiac_signs (sign, name_zh, name_en, date_from, date_to, element)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [s.sign, s.name_zh, s.name_en, s.date_from, s.date_to, s.element],
    );
  }
  for (const m of HOLIDAYS_META) {
    await pool.query(
      `INSERT IGNORE INTO holidays_meta
        (id, name_zh, name_en, description, origin, customs, taboos, food, greeting)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m.id,
        m.name_zh,
        m.name_en,
        m.description,
        m.origin,
        JSON.stringify(m.customs),
        JSON.stringify(m.taboos),
        m.food,
        m.greeting,
      ],
    );
  }
  for (const row of PENSION_REGION_SEEDS) {
    await pool.query(
      `INSERT IGNORE INTO pension_bases
        (region_code, region_name, year, wage_base, transition_coeff, source, source_url, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.regionCode,
        row.regionName,
        row.year,
        row.wageBase,
        row.transitionCoeff,
        row.source,
        row.sourceUrl,
        row.note,
      ],
    );
  }
}

export interface MigrationReport {
  tables: Record<string, number>;
  total: number;
}

/**
 * 把 SQLite 数据库中的全部业务数据转写到 MySQL。
 *
 * - 按外键顺序逐表读取、UPSERT（`ON DUPLICATE KEY UPDATE`），不删除 MySQL 已有数据；
 * - JSON 列与 DATETIME 列做格式规整；
 * - 返回每张表实际处理的记录数，便于脚本核对。
 */
export async function migrateSqliteToMysql(
  sqlitePath: string,
  pool: MysqlPoolLike,
): Promise<MigrationReport> {
  const sqlite = new Database(sqlitePath, { readonly: true });
  const report: Record<string, number> = {};
  let total = 0;
  try {
    const existingTables = new Set(
      sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((r) => String((r as { name: string }).name)),
    );

    for (const table of MIGRATION_TABLES) {
      if (!existingTables.has(table)) {
        report[table] = 0;
        continue;
      }
      const rows = sqlite.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
      if (rows.length === 0) {
        report[table] = 0;
        continue;
      }

      // 以 SQLite 实际列与 MySQL 实际列的交集为准，避免 schema 轻微差异导致 SQL 失败。
      const [colRows] = await pool.query(`SHOW COLUMNS FROM ${table}`);
      const mysqlCols = new Set(
        ((colRows ?? []) as Array<Record<string, unknown>>).map((c) => String(c.Field)),
      );
      const columns = Object.keys(rows[0]!).filter((c) => mysqlCols.has(c));
      if (columns.length === 0) {
        report[table] = 0;
        continue;
      }
      const keyColumn = columns.includes('date')
        ? columns.includes('sign') && table === 'horoscope'
          ? ['date', 'sign']
          : ['date']
        : columns.includes('id')
          ? ['id']
          : columns.includes('region_code')
            ? ['region_code']
            : columns.includes('token')
              ? ['token']
              : columns.includes('key')
                ? ['key']
                : columns.includes('sign')
                  ? ['sign']
                  : [columns[0]!];
      const updateColumns = columns.filter((c) => !keyColumn.includes(c));
      const updateClause =
        updateColumns.length > 0
          ? updateColumns.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')
          : `${keyColumn.map((c) => `\`${c}\``).join(', ')} = ${keyColumn.map((c) => `\`${c}\``).join(', ')}`;

      const jsonCols = JSON_COLUMNS[table];
      const dateCols = DATETIME_COLUMNS[table];
      let count = 0;
      // 批量多行 INSERT，大幅减少网络往返；每批行数按列数控制。
      const batchSize = Math.max(10, Math.floor(200 / Math.max(1, columns.length)));
      const rowPlaceholders = `(${columns.map(() => '?').join(', ')})`;
      for (let start = 0; start < rows.length; start += batchSize) {
        const batch = rows.slice(start, start + batchSize);
        const params: unknown[] = [];
        for (const row of batch) {
          for (const c of columns) {
            const v = row[c];
            if (jsonCols?.has(c)) {
              params.push(v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v));
            } else if (dateCols?.has(c)) {
              params.push(normalizeDatetime(v));
            } else {
              params.push(v ?? null);
            }
          }
        }
        const multiSql = `INSERT INTO \`${table}\` (${columns.map((c) => `\`${c}\``).join(', ')})
          VALUES ${batch.map(() => rowPlaceholders).join(', ')}
          ON DUPLICATE KEY UPDATE ${updateClause}`;
        await pool.query(multiSql, params);
        count += batch.length;
      }
      report[table] = count;
      total += count;
    }
  } finally {
    sqlite.close();
  }
  return { tables: report, total };
}
