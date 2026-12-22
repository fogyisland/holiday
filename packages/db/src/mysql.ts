import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Almanac,
  ApiTokenInfo,
  ApiTokenRecord,
  ApplicationStatus,
  AuditLog,
  Day,
  Horoscope,
  HolidaysMeta,
  Lead,
  PublicUser,
  SessionRecord,
  SystemSettings,
  TokenApplication,
  TokenKind,
  UserRecord,
  UserRole,
  UserStatus,
  PensionBase,
  UserSavedRecord,
  ZodiacSign,
  SessionInfo,
  UserQuery,
  AuditQuery,
} from '@holiday/shared';
import { DEFAULT_SYSTEM_SETTINGS } from '@holiday/shared';
import { sessionKey } from './sessionKey.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** MySQL 连接参数（支持独立字段或 MYSQL_URL）。 */
export interface MysqlConfig {
  url?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  connectionLimit?: number;
}

/** 轻量 mysql2 连接池接口（避免在未安装 mysql2 包时阻断 TypeScript 构建）。 */
export interface MysqlConnectionLike {
  query(sql: string, params?: unknown[]): Promise<[unknown, unknown]>;
  release?(): void;
  beginTransaction?(): Promise<void>;
  commit?(): Promise<void>;
  rollback?(): Promise<void>;
}

export interface MysqlPoolLike {
  query(sql: string, params?: unknown[]): Promise<[unknown, unknown]>;
  getConnection?(): Promise<MysqlConnectionLike>;
  end(): Promise<void>;
}

/** 把 mysql2 返回的 Date / 字符串统一成 ISO 字符串（DATETIME 默认会被驱动解析成 Date）。 */
function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (value === null || value === undefined) return '';
  return String(value);
}

function toNullableIsoString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * 把 ISO 字符串 / Date 规整成 MySQL DATETIME 可接受的本地时间 `YYYY-MM-DD HH:MM:SS`。
 *
 * MySQL 严格模式（STRICT_TRANS_TABLES）会直接拒绝 `2026-12-21T08:00:00.000Z`
 * 这种带 T/Z 的 ISO 串（ER_TRUNCATED_WRONG_VALUE），导致登录建会话、签发 Token
 * 等写入全部失败。统一按本地时间写入，读回时 mysql2 按本地时间解析成 Date，
 * 再由 toIsoString 转回正确的 UTC ISO 时刻。
 */
export function toMysqlDatetime(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

interface Mysql2Module {
  createPool(config: Record<string, unknown>): MysqlPoolLike;
}

async function loadMysql2(): Promise<Mysql2Module> {
  try {
    // 动态导入：在离线安装 mysql2 前也能正常通过 tsc 与现有 SQLite 单测。
    const modName = 'mysql2/promise';
    const mod = (await import(modName)) as Mysql2Module;
    return mod;
  } catch {
    throw new Error(
      '未检测到 mysql2 依赖，请先执行：npm install mysql2 --workspace @holiday/db',
    );
  }
}

export function mysqlConfigFromEnv(env: NodeJS.ProcessEnv = process.env): MysqlConfig {
  if (env.MYSQL_URL) {
    return { url: env.MYSQL_URL };
  }
  return {
    host: env.MYSQL_HOST ?? '127.0.0.1',
    port: Number(env.MYSQL_PORT ?? 3306),
    user: env.MYSQL_USER ?? 'root',
    password: env.MYSQL_PASSWORD ?? '',
    database: env.MYSQL_DATABASE ?? 'holiday',
    connectionLimit: Number(env.MYSQL_POOL_LIMIT ?? 10),
  };
}

/** 读取 `schema.mysql.sql` 建表语句（按分号拆分，供逐条执行）。 */
export function loadMysqlSchemaStatements(): string[] {
  const distPath = join(__dirname, 'schema.mysql.sql');
  let sql: string;
  try {
    sql = readFileSync(distPath, 'utf-8');
  } catch {
    sql = readFileSync(join(__dirname, '..', 'src', 'schema.mysql.sql'), 'utf-8');
  }
  return sql
    .split(/;\s*\r?\n/)
    .map((s) => s.replace(/--.*$/gm, '').trim())
    .filter((s) => s.length > 0);
}

/** 创建 MySQL 连接池。 */
export async function createMysqlPool(config: MysqlConfig): Promise<MysqlPoolLike> {
  const mysql = await loadMysql2();
  if (config.url) {
    return mysql.createPool({
      uri: config.url,
      waitForConnections: true,
      connectionLimit: config.connectionLimit ?? 10,
      charset: 'utf8mb4',
    });
  }
  return mysql.createPool({
    host: config.host ?? '127.0.0.1',
    port: config.port ?? 3306,
    user: config.user ?? 'root',
    password: config.password ?? '',
    database: config.database ?? 'holiday',
    waitForConnections: true,
    connectionLimit: config.connectionLimit ?? 10,
    charset: 'utf8mb4',
  });
}

/** 测试 MySQL 连通性，并可选执行全量建表脚本。 */
export async function testMysqlConnection(
  config: MysqlConfig,
  options: { initSchema?: boolean } = {},
): Promise<{ ok: true; tablesInitialized: boolean; serverVersion: string }> {
  const pool = await createMysqlPool(config);
  try {
    const [rows] = await pool.query('SELECT VERSION() AS version');
    const version = String((rows as Array<{ version?: string }>)[0]?.version ?? 'unknown');
    if (options.initSchema) {
      await runMysqlMigrations(pool);
    }
    return {
      ok: true,
      tablesInitialized: Boolean(options.initSchema),
      serverVersion: version,
    };
  } finally {
    await pool.end();
  }
}

/** 执行 `schema.mysql.sql` 全部建表语句。 */
export async function runMysqlMigrations(pool: MysqlPoolLike): Promise<void> {
  for (const stmt of loadMysqlSchemaStatements()) {
    await pool.query(stmt);
  }
}

/** 全平台异步 MySQL 查询层（覆盖全部业务表与后台管理表）。 */
export function createMysqlQueries(pool: MysqlPoolLike) {
  // 事务绑定连接按异步上下文隔离：并发的两个事务各自持有自己的连接，
  // 互不串线（之前用闭包变量 txConnection，后开始的事务会覆盖前一个，
  // 结束时把 txConnection 清空还会让前一个事务的后续查询掉回连接池）。
  const txContext = new AsyncLocalStorage<MysqlConnectionLike>();
  const q = async <T>(sql: string, params: unknown[] = []): Promise<T> => {
    const executor = txContext.getStore() ?? pool;
    const [rows] = await executor.query(sql, params);
    return rows as T;
  };

  const parseJson = <T>(val: unknown, fallback: T): T => {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'string') {
      try {
        return JSON.parse(val) as T;
      } catch {
        return fallback;
      }
    }
    return val as T;
  };

  return {
    async close(): Promise<void> {
      await pool.end();
    },

    /* ---------- Days ---------- */
    /** 在单个 MySQL 事务中执行多项写入，失败自动回滚。 */
    /**
     * **抢占**系统初始化权：把 `system.initialized` 从 false 改成 true，
     * 只有一个调用者能成功（返回 true 表示抢到了）。
     *
     * 与 SQLite 版同构：`INSERT IGNORE` 先确保行存在，
     * 再用条件 UPDATE 抢锁（并发时只有一个的 `affectedRows` 为 1）。
     */
    async claimInitialization(updatedBy: string): Promise<boolean> {
      await q(
        `INSERT IGNORE INTO system_settings (\`key\`, value, updated_by, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
        ['system.initialized', JSON.stringify(false), updatedBy],
      );
      const result = await q<{ affectedRows?: number } | Array<{ affectedRows?: number }>>(
        `UPDATE system_settings
            SET value = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
          WHERE \`key\` = ? AND (value IS NULL OR value != ?)`,
        [JSON.stringify(true), updatedBy, 'system.initialized', JSON.stringify(true)],
      );
      // mysql2 对 UPDATE 返回 ResultSetHeader 对象（不是行数组）；SQLite 适配器才返回数组。
      const affected = Array.isArray(result) ? result[0]?.affectedRows : result?.affectedRows;
      return Number(affected ?? 0) > 0;
    },
    async transaction<T>(fn: () => Promise<T>): Promise<T> {
      // 嵌套事务：直接复用外层连接，避免隐式提交破坏原子性。
      if (txContext.getStore()) {
        return fn();
      }
      // 真实 mysql2 连接池优先用独立连接执行事务，避免多条语句落到不同连接上。
      if (typeof pool.getConnection === 'function') {
        const conn = await pool.getConnection();
        try {
          await conn.query('START TRANSACTION');
          const value = await txContext.run(conn, fn);
          await conn.query('COMMIT');
          return value;
        } catch (error) {
          await conn.query('ROLLBACK').catch(() => undefined);
          throw error;
        } finally {
          conn.release?.();
        }
      }
      // 测试桩 / 轻量 pool 回退路径。
      await q('START TRANSACTION');
      try {
        const value = await fn();
        await q('COMMIT');
        return value;
      } catch (error) {
        await q('ROLLBACK').catch(() => undefined);
        throw error;
      }
    },

    /** 某年已有数据来源，供采集防降级使用。 */
    async getYearSources(year: number): Promise<string[]> {
      const rows = await q<Array<{ source: string }>>(
        'SELECT DISTINCT source FROM days WHERE year = ?',
        [year],
      );
      return rows.map((r) => String(r.source));
    },

    async upsertDay(day: Day): Promise<void> {
      await q(
        `INSERT INTO days (date, year, is_legal_holiday, is_observed_off, is_makeup_work,
                           holiday_name, day_type, pay_multiplier, source, source_url, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           year = VALUES(year),
           is_legal_holiday = VALUES(is_legal_holiday),
           is_observed_off = VALUES(is_observed_off),
           is_makeup_work = VALUES(is_makeup_work),
           holiday_name = VALUES(holiday_name),
           day_type = VALUES(day_type),
           pay_multiplier = VALUES(pay_multiplier),
           source = VALUES(source),
           source_url = VALUES(source_url),
           notes = VALUES(notes),
           generated_at = CURRENT_TIMESTAMP`,
        [
          day.date,
          day.year,
          day.isLegalHoliday ? 1 : 0,
          day.isObservedOff ? 1 : 0,
          day.isMakeupWork ? 1 : 0,
          day.holidayName,
          day.dayType,
          day.payMultiplier,
          day.source,
          day.sourceUrl,
          day.notes,
        ],
      );
    },
    async getDayByDate(date: string): Promise<Day | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM days WHERE date = ? LIMIT 1`,
        [date],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        date: String(r.date),
        year: Number(r.year),
        isLegalHoliday: Number(r.is_legal_holiday) === 1,
        isObservedOff: Number(r.is_observed_off) === 1,
        isMakeupWork: Number(r.is_makeup_work) === 1,
        holidayName: (r.holiday_name as string | null) ?? null,
        dayType: r.day_type as Day['dayType'],
        payMultiplier: Number(r.pay_multiplier),
        source: r.source as Day['source'],
        sourceUrl: (r.source_url as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
      };
    },
    async getNextLegalHoliday(afterDate: string): Promise<Day | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM days WHERE date > ? AND is_legal_holiday = 1 ORDER BY date LIMIT 1`,
        [afterDate],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        date: String(r.date),
        year: Number(r.year),
        isLegalHoliday: true,
        isObservedOff: Number(r.is_observed_off) === 1,
        isMakeupWork: Number(r.is_makeup_work) === 1,
        holidayName: (r.holiday_name as string | null) ?? null,
        dayType: r.day_type as Day['dayType'],
        payMultiplier: Number(r.pay_multiplier),
        source: r.source as Day['source'],
        sourceUrl: (r.source_url as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
      };
    },
    async getDaysByYear(year: number): Promise<Day[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM days WHERE year = ? ORDER BY date`,
        [year],
      );
      return rows.map((r) => ({
        date: String(r.date),
        year: Number(r.year),
        isLegalHoliday: Number(r.is_legal_holiday) === 1,
        isObservedOff: Number(r.is_observed_off) === 1,
        isMakeupWork: Number(r.is_makeup_work) === 1,
        holidayName: (r.holiday_name as string | null) ?? null,
        dayType: r.day_type as Day['dayType'],
        payMultiplier: Number(r.pay_multiplier),
        source: r.source as Day['source'],
        sourceUrl: (r.source_url as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
      }));
    },
    async listYears(): Promise<number[]> {
      const rows = await q<Array<{ year: number }>>(
        `SELECT DISTINCT year FROM days ORDER BY year`,
      );
      return rows.map((r) => Number(r.year));
    },
    async getYearSummaries(): Promise<Array<{
      year: number;
      days: number;
      officialDays: number;
      legalDays: number;
      observedOffDays: number;
      makeupWorkdays: number;
      sourceUrl: string | null;
    }>> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT year,
          COUNT(*) AS days,
          SUM(CASE WHEN source = 'official' THEN 1 ELSE 0 END) AS official_days,
          SUM(is_legal_holiday) AS legal_days,
          SUM(is_observed_off) AS observed_off_days,
          SUM(is_makeup_work) AS makeup_workdays,
          MAX(CASE WHEN source = 'official' THEN source_url END) AS source_url
        FROM days
        GROUP BY year
        ORDER BY year`,
      );
      return rows.map((r) => ({
        year: Number(r.year),
        days: Number(r.days),
        officialDays: Number(r.official_days ?? 0),
        legalDays: Number(r.legal_days ?? 0),
        observedOffDays: Number(r.observed_off_days ?? 0),
        makeupWorkdays: Number(r.makeup_workdays ?? 0),
        sourceUrl: (r.source_url as string | null) ?? null,
      }));
    },

    async getDaysRange(from: string, to: string): Promise<Day[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        'SELECT * FROM days WHERE date >= ? AND date <= ? ORDER BY date',
        [from, to],
      );
      return rows.map((r) => ({
        date: String(r.date), year: Number(r.year),
        isLegalHoliday: Number(r.is_legal_holiday) === 1,
        isObservedOff: Number(r.is_observed_off) === 1,
        isMakeupWork: Number(r.is_makeup_work) === 1,
        holidayName: (r.holiday_name as string | null) ?? null,
        dayType: r.day_type as Day['dayType'], payMultiplier: Number(r.pay_multiplier),
        source: r.source as Day['source'], sourceUrl: (r.source_url as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
      }));
    },
    async getAlmanacRange(from: string, to: string): Promise<Almanac[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        'SELECT * FROM almanac WHERE date >= ? AND date <= ? ORDER BY date',
        [from, to],
      );
      return rows.map((r) => ({
        date: String(r.date),
        lunarYear: (r.lunar_year as string | null) ?? null,
        lunarMonth: (r.lunar_month as number | null) ?? null,
        lunarDay: (r.lunar_day as number | null) ?? null,
        monthZh: (r.month_zh as string | null) ?? null,
        dayZh: (r.day_zh as string | null) ?? null,
        ganzhiYear: (r.ganzhi_year as string | null) ?? null,
        ganzhiMonth: (r.ganzhi_month as string | null) ?? null,
        ganzhiDay: (r.ganzhi_day as string | null) ?? null,
        yi: parseJson<string[]>(r.yi, []),
        ji: parseJson<string[]>(r.ji, []),
        chong: (r.chong as string | null) ?? null,
        xingxiu: (r.xingxiu as string | null) ?? null,
        jishen: parseJson<string[]>(r.jishen, []),
        xiongshen: parseJson<string[]>(r.xiongshen, []),
        caiShen: (r.cai_shen as string | null) ?? null,
        xiShen: (r.xi_shen as string | null) ?? null,
        fuShen: (r.fu_shen as string | null) ?? null,
        pengzu: parseJson<Almanac['pengzu']>(r.pengzu, {}),
        source: (r.source as Almanac['source']) ?? 'computed',
      }));
    },

    /** 批量写入年度种子（初始化第 4 页使用，分块多行 INSERT 大幅减少往返）。 */
    async bulkUpsertYearData(payload: {
      days: Day[];
      almanac: Almanac[];
      horoscope: Horoscope[];
    }): Promise<void> {
      const chunkSize = 200;
      for (let i = 0; i < payload.days.length; i += chunkSize) {
        const chunk = payload.days.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params = chunk.flatMap((day) => [
          day.date,
          day.year,
          day.isLegalHoliday ? 1 : 0,
          day.isObservedOff ? 1 : 0,
          day.isMakeupWork ? 1 : 0,
          day.holidayName,
          day.dayType,
          day.payMultiplier,
          day.source,
          day.sourceUrl,
          day.notes,
        ]);
        await q(
          `INSERT INTO days (date, year, is_legal_holiday, is_observed_off, is_makeup_work,
                             holiday_name, day_type, pay_multiplier, source, source_url, notes)
           VALUES ${placeholders}
           ON DUPLICATE KEY UPDATE
             year = VALUES(year),
             is_legal_holiday = VALUES(is_legal_holiday),
             is_observed_off = VALUES(is_observed_off),
             is_makeup_work = VALUES(is_makeup_work),
             holiday_name = VALUES(holiday_name),
             day_type = VALUES(day_type),
             pay_multiplier = VALUES(pay_multiplier),
             source = VALUES(source),
             source_url = VALUES(source_url),
             notes = VALUES(notes),
             generated_at = CURRENT_TIMESTAMP`,
          params,
        );
      }
      for (let i = 0; i < payload.almanac.length; i += chunkSize) {
        const chunk = payload.almanac.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params = chunk.flatMap((row) => [
          row.date,
          row.lunarYear,
          row.lunarMonth,
          row.lunarDay,
          row.monthZh,
          row.dayZh,
          row.ganzhiYear,
          row.ganzhiMonth,
          row.ganzhiDay,
          JSON.stringify(row.yi),
          JSON.stringify(row.ji),
          row.chong,
          row.xingxiu,
          JSON.stringify(row.jishen),
          JSON.stringify(row.xiongshen),
          row.caiShen,
          row.xiShen,
          row.fuShen,
          JSON.stringify(row.pengzu),
          row.source,
        ]);
        await q(
          `INSERT INTO almanac (date, lunar_year, lunar_month, lunar_day, month_zh, day_zh,
            ganzhi_year, ganzhi_month, ganzhi_day, yi, ji, chong, xingxiu, jishen, xiongshen,
            cai_shen, xi_shen, fu_shen, pengzu, source)
           VALUES ${placeholders}
           ON DUPLICATE KEY UPDATE lunar_year=VALUES(lunar_year), lunar_month=VALUES(lunar_month),
            lunar_day=VALUES(lunar_day), month_zh=VALUES(month_zh), day_zh=VALUES(day_zh),
            ganzhi_year=VALUES(ganzhi_year), ganzhi_month=VALUES(ganzhi_month), ganzhi_day=VALUES(ganzhi_day),
            yi=VALUES(yi), ji=VALUES(ji), chong=VALUES(chong), xingxiu=VALUES(xingxiu),
            jishen=VALUES(jishen), xiongshen=VALUES(xiongshen), cai_shen=VALUES(cai_shen),
            xi_shen=VALUES(xi_shen), fu_shen=VALUES(fu_shen), pengzu=VALUES(pengzu), source=VALUES(source)`,
          params,
        );
      }
      for (let i = 0; i < payload.horoscope.length; i += chunkSize) {
        const chunk = payload.horoscope.slice(i, i + chunkSize);
        const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params = chunk.flatMap((row) => [
          row.date,
          row.sign,
          row.overall,
          row.love,
          row.career,
          row.wealth,
          row.health,
          row.overallText,
          row.loveText,
          row.careerText,
          row.wealthText,
          row.healthText,
          row.luckyColor,
          row.luckyNumber,
          row.source,
        ]);
        await q(
          `INSERT INTO horoscope (date, sign, overall, love, career, wealth, health,
            overall_text, love_text, career_text, wealth_text, health_text, lucky_color, lucky_number, source)
           VALUES ${placeholders}
           ON DUPLICATE KEY UPDATE overall=VALUES(overall), love=VALUES(love), career=VALUES(career),
            wealth=VALUES(wealth), health=VALUES(health), overall_text=VALUES(overall_text),
            love_text=VALUES(love_text), career_text=VALUES(career_text), wealth_text=VALUES(wealth_text),
            health_text=VALUES(health_text), lucky_color=VALUES(lucky_color), lucky_number=VALUES(lucky_number), source=VALUES(source)`,
          params,
        );
      }
    },

    async upsertAlmanac(row: Almanac): Promise<void> {
      await q(
        `INSERT INTO almanac (date, lunar_year, lunar_month, lunar_day, month_zh, day_zh,
          ganzhi_year, ganzhi_month, ganzhi_day, yi, ji, chong, xingxiu, jishen, xiongshen,
          cai_shen, xi_shen, fu_shen, pengzu, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE lunar_year=VALUES(lunar_year), lunar_month=VALUES(lunar_month),
          lunar_day=VALUES(lunar_day), month_zh=VALUES(month_zh), day_zh=VALUES(day_zh),
          ganzhi_year=VALUES(ganzhi_year), ganzhi_month=VALUES(ganzhi_month), ganzhi_day=VALUES(ganzhi_day),
          yi=VALUES(yi), ji=VALUES(ji), chong=VALUES(chong), xingxiu=VALUES(xingxiu),
          jishen=VALUES(jishen), xiongshen=VALUES(xiongshen), cai_shen=VALUES(cai_shen),
          xi_shen=VALUES(xi_shen), fu_shen=VALUES(fu_shen), pengzu=VALUES(pengzu), source=VALUES(source)`,
        [row.date, row.lunarYear, row.lunarMonth, row.lunarDay, row.monthZh, row.dayZh,
          row.ganzhiYear, row.ganzhiMonth, row.ganzhiDay, JSON.stringify(row.yi), JSON.stringify(row.ji),
          row.chong, row.xingxiu, JSON.stringify(row.jishen), JSON.stringify(row.xiongshen), row.caiShen,
          row.xiShen, row.fuShen, JSON.stringify(row.pengzu), row.source],
      );
    },
    async upsertHoroscope(row: Horoscope): Promise<void> {
      await q(
        `INSERT INTO horoscope (date, sign, overall, love, career, wealth, health,
          overall_text, love_text, career_text, wealth_text, health_text, lucky_color, lucky_number, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE overall=VALUES(overall), love=VALUES(love), career=VALUES(career),
          wealth=VALUES(wealth), health=VALUES(health), overall_text=VALUES(overall_text),
          love_text=VALUES(love_text), career_text=VALUES(career_text), wealth_text=VALUES(wealth_text),
          health_text=VALUES(health_text), lucky_color=VALUES(lucky_color), lucky_number=VALUES(lucky_number), source=VALUES(source)`,
        [row.date, row.sign, row.overall, row.love, row.career, row.wealth, row.health,
          row.overallText, row.loveText, row.careerText, row.wealthText, row.healthText,
          row.luckyColor, row.luckyNumber, row.source],
      );
    },

    /* ---------- Almanac / Horoscope / Zodiac / HolidaysMeta ---------- */
    async getAlmanac(date: string): Promise<Almanac | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM almanac WHERE date = ? LIMIT 1`,
        [date],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        date: String(r.date),
        lunarYear: (r.lunar_year as string | null) ?? null,
        lunarMonth: (r.lunar_month as number | null) ?? null,
        lunarDay: (r.lunar_day as number | null) ?? null,
        monthZh: (r.month_zh as string | null) ?? null,
        dayZh: (r.day_zh as string | null) ?? null,
        ganzhiYear: (r.ganzhi_year as string | null) ?? null,
        ganzhiMonth: (r.ganzhi_month as string | null) ?? null,
        ganzhiDay: (r.ganzhi_day as string | null) ?? null,
        yi: parseJson<string[]>(r.yi, []),
        ji: parseJson<string[]>(r.ji, []),
        chong: (r.chong as string | null) ?? null,
        xingxiu: (r.xingxiu as string | null) ?? null,
        jishen: parseJson<string[]>(r.jishen, []),
        xiongshen: parseJson<string[]>(r.xiongshen, []),
        caiShen: (r.cai_shen as string | null) ?? null,
        xiShen: (r.xi_shen as string | null) ?? null,
        fuShen: (r.fu_shen as string | null) ?? null,
        pengzu: parseJson<Almanac['pengzu']>(r.pengzu, {}),
        source: (r.source as Almanac['source']) ?? 'computed',
      };
    },
    async getHoroscopesByDate(date: string): Promise<Horoscope[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM horoscope WHERE date = ?`,
        [date],
      );
      return rows.map((r) => ({
        date: String(r.date),
        sign: String(r.sign),
        overall: Number(r.overall),
        love: Number(r.love),
        career: Number(r.career),
        wealth: Number(r.wealth),
        health: Number(r.health),
        overallText: (r.overall_text as string | null) ?? null,
        loveText: (r.love_text as string | null) ?? null,
        careerText: (r.career_text as string | null) ?? null,
        wealthText: (r.wealth_text as string | null) ?? null,
        healthText: (r.health_text as string | null) ?? null,
        luckyColor: (r.lucky_color as string | null) ?? null,
        luckyNumber: (r.lucky_number as number | null) ?? null,
        source: (r.source as Horoscope['source']) ?? 'computed',
      }));
    },
    async getHoroscope(date: string, sign: string): Promise<Horoscope | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM horoscope WHERE date = ? AND sign = ? LIMIT 1`,
        [date, sign],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        date: String(r.date),
        sign: String(r.sign),
        overall: Number(r.overall),
        love: Number(r.love),
        career: Number(r.career),
        wealth: Number(r.wealth),
        health: Number(r.health),
        overallText: (r.overall_text as string | null) ?? null,
        loveText: (r.love_text as string | null) ?? null,
        careerText: (r.career_text as string | null) ?? null,
        wealthText: (r.wealth_text as string | null) ?? null,
        healthText: (r.health_text as string | null) ?? null,
        luckyColor: (r.lucky_color as string | null) ?? null,
        luckyNumber: (r.lucky_number as number | null) ?? null,
        source: (r.source as Horoscope['source']) ?? 'computed',
      };
    },
    async getAllZodiacSigns(): Promise<ZodiacSign[]> {
      const rows = await q<Array<Record<string, unknown>>>(`SELECT * FROM zodiac_signs`);
      return rows.map((r) => ({
        sign: String(r.sign),
        nameZh: String(r.name_zh),
        nameEn: String(r.name_en),
        dateFrom: String(r.date_from),
        dateTo: String(r.date_to),
        element: String(r.element),
      }));
    },
    async getHolidaysMeta(id: string): Promise<HolidaysMeta | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        'SELECT * FROM holidays_meta WHERE id = ? LIMIT 1', [id],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id), nameZh: String(r.name_zh),
        nameEn: (r.name_en as string | null) ?? null,
        description: (r.description as string | null) ?? null,
        origin: (r.origin as string | null) ?? null,
        customs: parseJson<string[]>(r.customs, []), taboos: parseJson<string[]>(r.taboos, []),
        food: (r.food as string | null) ?? null, greeting: (r.greeting as string | null) ?? null,
      };
    },
    async getAllHolidaysMeta(): Promise<HolidaysMeta[]> {
      const rows = await q<Array<Record<string, unknown>>>(`SELECT * FROM holidays_meta`);
      return rows.map((r) => ({
        id: String(r.id),
        nameZh: String(r.name_zh),
        nameEn: (r.name_en as string | null) ?? null,
        description: (r.description as string | null) ?? null,
        origin: (r.origin as string | null) ?? null,
        customs: parseJson<string[]>(r.customs, []),
        taboos: parseJson<string[]>(r.taboos, []),
        food: (r.food as string | null) ?? null,
        greeting: (r.greeting as string | null) ?? null,
      }));
    },
    async upsertHolidaysMeta(meta: HolidaysMeta): Promise<void> {
      await q(
        `INSERT INTO holidays_meta (id, name_zh, name_en, description, origin, customs, taboos, food, greeting)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name_zh=VALUES(name_zh), name_en=VALUES(name_en),
          description=VALUES(description), origin=VALUES(origin), customs=VALUES(customs),
          taboos=VALUES(taboos), food=VALUES(food), greeting=VALUES(greeting)`,
        [
          meta.id,
          meta.nameZh,
          meta.nameEn,
          meta.description,
          meta.origin,
          JSON.stringify(meta.customs),
          JSON.stringify(meta.taboos),
          meta.food,
          meta.greeting,
        ],
      );
    },

    /* ---------- Leads ---------- */
    async insertLead(lead: Lead): Promise<void> {
      await q(
        `INSERT INTO leads (id, name, email, company, phone, company_size, plan, message, source, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          lead.id,
          lead.name,
          lead.email,
          lead.company,
          lead.phone,
          lead.companySize,
          lead.plan,
          lead.message,
          lead.source,
          lead.status,
        ],
      );
    },
    async listLeads(limit = 100): Promise<Lead[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM leads ORDER BY created_at DESC LIMIT ?`,
        [limit],
      );
      return rows.map((r) => ({
        id: String(r.id),
        createdAt: toIsoString(r.created_at),
        name: String(r.name),
        email: String(r.email),
        company: (r.company as string | null) ?? null,
        phone: (r.phone as string | null) ?? null,
        companySize: (r.company_size as string | null) ?? null,
        plan: (r.plan as string | null) ?? null,
        message: String(r.message),
        source: String(r.source),
        status: String(r.status),
      }));
    },

    /* ---------- Users / Sessions ---------- */
    async createUser(input: {
      id: string;
      username: string;
      email: string;
      passwordHash: string;
      role?: UserRole;
      status?: UserStatus;
    }): Promise<PublicUser> {
      await q(
        `INSERT INTO users (id, username, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          input.id,
          input.username,
          input.email,
          input.passwordHash,
          input.role ?? 'user',
          input.status ?? 'active',
        ],
      );
      const user = await this.getUserById(input.id);
      if (!user) throw new Error('创建用户后读取失败');
      const { passwordHash: _ignored, ...pub } = user;
      void _ignored;
      return pub;
    },
    async getUserByLogin(login: string): Promise<UserRecord | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        'SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1', [login, login],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id), username: String(r.username), email: String(r.email),
        passwordHash: String(r.password_hash), role: r.role as UserRole,
        status: r.status as UserStatus, createdAt: toIsoString(r.created_at),
        lastLoginAt: toNullableIsoString(r.last_login_at),
      };
    },
    async listUsers(limit = 200): Promise<PublicUser[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        'SELECT id, username, email, role, status, created_at, last_login_at FROM users ORDER BY created_at DESC LIMIT ?', [limit],
      );
      return rows.map((r) => ({
        id: String(r.id), username: String(r.username), email: String(r.email),
        role: r.role as UserRole, status: r.status as UserStatus,
        createdAt: toIsoString(r.created_at), lastLoginAt: toNullableIsoString(r.last_login_at),
      }));
    },
    /** 带筛选与分页的用户列表（后台「用户管理」用）。 */
    async searchUsers(filter: UserQuery): Promise<{ users: PublicUser[]; total: number }> {
      const where: string[] = [];
      const params: unknown[] = [];
      if (filter.q) {
        where.push('(username LIKE ? OR email LIKE ?)');
        const like = `%${filter.q}%`;
        params.push(like, like);
      }
      if (filter.role) {
        where.push('role = ?');
        params.push(filter.role);
      }
      if (filter.status) {
        where.push('status = ?');
        params.push(filter.status);
      }
      const clause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : '';
      const countRows = await q<Array<{ count: number }>>(
        `SELECT COUNT(*) AS count FROM users${clause}`,
        params,
      );
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT id, username, email, role, status, created_at, last_login_at
           FROM users${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, filter.limit ?? 50, filter.offset ?? 0],
      );
      return {
        total: Number(countRows[0]?.count ?? 0),
        users: rows.map((r) => ({
          id: String(r.id), username: String(r.username), email: String(r.email),
          role: r.role as UserRole, status: r.status as UserStatus,
          createdAt: toIsoString(r.created_at), lastLoginAt: toNullableIsoString(r.last_login_at),
        })),
      };
    },
    /** 活跃会话列表（后台「会话管理」用）。 */
    async listActiveSessions(): Promise<SessionInfo[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT s.token, s.user_id, s.created_at, s.expires_at, u.username, u.email
           FROM sessions s LEFT JOIN users u ON u.id = s.user_id
          ORDER BY s.created_at DESC`,
      );
      return rows.map((r) => ({
        id: String(r.token).slice(0, 12),
        userId: String(r.user_id),
        username: (r.username as string | null) ?? null,
        email: (r.email as string | null) ?? null,
        createdAt: toIsoString(r.created_at),
        expiresAt: toIsoString(r.expires_at),
      }));
    },
    async countUsers(): Promise<number> {
      const rows = await q<Array<{ count: number }>>('SELECT COUNT(*) AS count FROM users');
      return Number(rows[0]?.count ?? 0);
    },
    async touchUserLogin(id: string): Promise<void> {
      await q('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    },
    async setUserStatus(id: string, status: UserStatus): Promise<void> {
      await q('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    },
    async setUserRole(id: string, role: UserRole): Promise<void> {
      await q('UPDATE users SET role = ? WHERE id = ?', [role, id]);
    },
    /** 修改密码。调用方负责在改完后吊销该用户的全部会话。 */
    async setUserPassword(id: string, passwordHash: string): Promise<void> {
      await q('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, id]);
    },
    async getUserById(id: string): Promise<UserRecord | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM users WHERE id = ? LIMIT 1`,
        [id],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id),
        username: String(r.username),
        email: String(r.email),
        passwordHash: String(r.password_hash),
        role: r.role as UserRole,
        status: r.status as UserStatus,
        createdAt: toIsoString(r.created_at),
        lastLoginAt: toNullableIsoString(r.last_login_at),
      };
    },
    async createSession(token: string, userId: string, expiresAt: string): Promise<void> {
      // 存哈希而不是原始令牌：数据库泄露不等于会话可用（见 sessionKey.ts）。
      await q(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`, [
        sessionKey(token),
        userId,
        toMysqlDatetime(expiresAt),
      ]);
    },
    async getSession(token: string): Promise<SessionRecord | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM sessions WHERE token = ? LIMIT 1`,
        [sessionKey(token)],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        token: String(r.token),
        userId: String(r.user_id),
        createdAt: toIsoString(r.created_at),
        expiresAt: toIsoString(r.expires_at),
      };
    },

    async deleteSession(token: string): Promise<void> {
      await q('DELETE FROM sessions WHERE token = ?', [sessionKey(token)]);
    },
    /** 吊销某个用户的**全部**会话（改密码、禁用账号、发现被盗时用）。 */
    async deleteSessionsByUser(userId: string): Promise<void> {
      await q('DELETE FROM sessions WHERE user_id = ?', [userId]);
    },
    /** 按令牌哈希的前缀删除会话（后台「会话管理」吊销单个会话）。 */
    async deleteSessionsByPrefix(prefix: string): Promise<void> {
      await q('DELETE FROM sessions WHERE token LIKE ?', [`${prefix}%`]);
    },
    async purgeExpiredSessions(): Promise<void> {
      await q('DELETE FROM sessions WHERE expires_at <= ?', [toMysqlDatetime(new Date())]);
    },

    /* ---------- Token Applications / Tokens ---------- */
    async getTokenApplicationById(id: string): Promise<TokenApplication | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT a.*, u.username, u.email FROM token_applications a JOIN users u ON u.id=a.user_id WHERE a.id=? LIMIT 1`, [id],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id), userId: String(r.user_id), username: r.username as string | undefined,
        email: r.email as string | undefined, kind: r.kind as TokenKind, name: String(r.name),
        purpose: String(r.purpose), requestedRateLimit: Number(r.requested_rate_limit),
        status: r.status as ApplicationStatus, reviewNote: (r.review_note as string | null) ?? null,
        reviewedBy: (r.reviewed_by as string | null) ?? null, reviewedAt: toNullableIsoString(r.reviewed_at),
        createdAt: toIsoString(r.created_at),
      };
    },
    async listUserApplications(userId: string): Promise<TokenApplication[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT a.*, u.username, u.email FROM token_applications a JOIN users u ON u.id=a.user_id WHERE a.user_id=? ORDER BY a.created_at DESC`, [userId],
      );
      return rows.map((r) => ({
        id: String(r.id), userId: String(r.user_id), username: r.username as string | undefined,
        email: r.email as string | undefined, kind: r.kind as TokenKind, name: String(r.name),
        purpose: String(r.purpose), requestedRateLimit: Number(r.requested_rate_limit),
        status: r.status as ApplicationStatus, reviewNote: (r.review_note as string | null) ?? null,
        reviewedBy: (r.reviewed_by as string | null) ?? null, reviewedAt: toNullableIsoString(r.reviewed_at),
        createdAt: toIsoString(r.created_at),
      }));
    },
    async listApplications(status?: ApplicationStatus, limit = 200): Promise<TokenApplication[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT a.*, u.username, u.email FROM token_applications a JOIN users u ON u.id=a.user_id ${status ? 'WHERE a.status=?' : ''} ORDER BY a.created_at DESC LIMIT ?`,
        status ? [status, limit] : [limit],
      );
      return rows.map((r) => ({
        id: String(r.id), userId: String(r.user_id), username: r.username as string | undefined,
        email: r.email as string | undefined, kind: r.kind as TokenKind, name: String(r.name),
        purpose: String(r.purpose), requestedRateLimit: Number(r.requested_rate_limit),
        status: r.status as ApplicationStatus, reviewNote: (r.review_note as string | null) ?? null,
        reviewedBy: (r.reviewed_by as string | null) ?? null, reviewedAt: toNullableIsoString(r.reviewed_at),
        createdAt: toIsoString(r.created_at),
      }));
    },
    async reviewTokenApplication(input: { id: string; status: ApplicationStatus; reviewNote: string | null; reviewedBy: string | null }): Promise<TokenApplication | null> {
      await q('UPDATE token_applications SET status=?, review_note=?, reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?', [input.status, input.reviewNote, input.reviewedBy, input.id]);
      return this.getTokenApplicationById(input.id);
    },
    async countPendingApplications(): Promise<number> {
      const rows = await q<Array<{ count: number }>>(`SELECT COUNT(*) AS count FROM token_applications WHERE status='pending'`);
      return Number(rows[0]?.count ?? 0);
    },
    async createApiToken(input: { id: string; tokenHash: string; tokenPrefix: string; userId: string; applicationId: string | null; kind: TokenKind; name: string; rateLimit: number; expiresAt: string | null }): Promise<ApiTokenInfo> {
      await q(`INSERT INTO api_tokens (id, token_hash, token_prefix, user_id, application_id, kind, name, rate_limit, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`, [input.id, input.tokenHash, input.tokenPrefix, input.userId, input.applicationId, input.kind, input.name, input.rateLimit, toMysqlDatetime(input.expiresAt)]);
      const token = await this.getApiTokenById(input.id);
      if (!token) throw new Error('创建 Token 后读取失败');
      return token;
    },
    async getApiTokenById(id: string): Promise<ApiTokenInfo | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT t.*, u.username FROM api_tokens t JOIN users u ON u.id=t.user_id WHERE t.id=? LIMIT 1`, [id],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id), tokenPrefix: String(r.token_prefix), userId: String(r.user_id),
        username: r.username as string | undefined, applicationId: (r.application_id as string | null) ?? null,
        kind: r.kind as TokenKind, name: String(r.name), rateLimit: Number(r.rate_limit),
        status: r.status as ApiTokenInfo['status'], createdAt: toIsoString(r.created_at),
        lastUsedAt: toNullableIsoString(r.last_used_at), expiresAt: toNullableIsoString(r.expires_at),
      };
    },
    async listUserTokens(userId: string): Promise<ApiTokenInfo[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT t.*, u.username FROM api_tokens t JOIN users u ON u.id=t.user_id WHERE t.user_id=? ORDER BY t.created_at DESC`, [userId],
      );
      return rows.map((r) => ({
        id: String(r.id), tokenPrefix: String(r.token_prefix), userId: String(r.user_id), username: r.username as string | undefined,
        applicationId: (r.application_id as string | null) ?? null, kind: r.kind as TokenKind, name: String(r.name),
        rateLimit: Number(r.rate_limit), status: r.status as ApiTokenInfo['status'], createdAt: toIsoString(r.created_at),
        lastUsedAt: toNullableIsoString(r.last_used_at), expiresAt: toNullableIsoString(r.expires_at),
      }));
    },
    async listAllTokens(limit = 200): Promise<ApiTokenInfo[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT t.*, u.username FROM api_tokens t JOIN users u ON u.id=t.user_id ORDER BY t.created_at DESC LIMIT ?`, [limit],
      );
      return rows.map((r) => ({
        id: String(r.id), tokenPrefix: String(r.token_prefix), userId: String(r.user_id), username: r.username as string | undefined,
        applicationId: (r.application_id as string | null) ?? null, kind: r.kind as TokenKind, name: String(r.name),
        rateLimit: Number(r.rate_limit), status: r.status as ApiTokenInfo['status'], createdAt: toIsoString(r.created_at),
        lastUsedAt: toNullableIsoString(r.last_used_at), expiresAt: toNullableIsoString(r.expires_at),
      }));
    },
    async revokeApiToken(id: string): Promise<void> {
      await q(`UPDATE api_tokens SET status='revoked' WHERE id=?`, [id]);
    },
    async touchApiTokenUsed(id: string): Promise<void> {
      await q('UPDATE api_tokens SET last_used_at=CURRENT_TIMESTAMP WHERE id=?', [id]);
    },
    async countActiveTokens(): Promise<number> {
      const rows = await q<Array<{ count: number }>>(`SELECT COUNT(*) AS count FROM api_tokens WHERE status='active'`);
      return Number(rows[0]?.count ?? 0);
    },
    async createTokenApplication(input: {
      id: string;
      userId: string;
      kind: TokenKind;
      name: string;
      purpose: string;
      requestedRateLimit: number;
    }): Promise<TokenApplication> {
      await q(
        `INSERT INTO token_applications (id, user_id, kind, name, purpose, requested_rate_limit, status)
         VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
        [input.id, input.userId, input.kind, input.name, input.purpose, input.requestedRateLimit],
      );
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT a.*, u.username, u.email FROM token_applications a JOIN users u ON u.id = a.user_id WHERE a.id = ? LIMIT 1`,
        [input.id],
      );
      const r = rows[0]!;
      return {
        id: String(r.id),
        userId: String(r.user_id),
        username: r.username as string | undefined,
        email: r.email as string | undefined,
        kind: r.kind as TokenKind,
        name: String(r.name),
        purpose: String(r.purpose),
        requestedRateLimit: Number(r.requested_rate_limit),
        status: r.status as ApplicationStatus,
        reviewNote: (r.review_note as string | null) ?? null,
        reviewedBy: (r.reviewed_by as string | null) ?? null,
        reviewedAt: toNullableIsoString(r.reviewed_at),
        createdAt: toIsoString(r.created_at),
      };
    },
    async getApiTokenByHash(tokenHash: string): Promise<ApiTokenRecord | null> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM api_tokens WHERE token_hash = ? LIMIT 1`,
        [tokenHash],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id),
        tokenHash: String(r.token_hash),
        tokenPrefix: String(r.token_prefix),
        userId: String(r.user_id),
        applicationId: (r.application_id as string | null) ?? null,
        kind: r.kind as TokenKind,
        name: String(r.name),
        rateLimit: Number(r.rate_limit),
        status: r.status as ApiTokenInfo['status'],
        createdAt: toIsoString(r.created_at),
        lastUsedAt: toNullableIsoString(r.last_used_at),
        expiresAt: toNullableIsoString(r.expires_at),
      };
    },

    /* ---------- System Settings / Audit Logs ---------- */
    async getSystemSettings(): Promise<SystemSettings> {
      const rows = await q<Array<{ key: string; value: string }>>(
        `SELECT \`key\`, \`value\` FROM system_settings`,
      );
      const map = new Map<string, unknown>();
      for (const row of rows) map.set(row.key, parseJson(row.value, row.value));
      return {
        initialized: Boolean(map.get('system.initialized') ?? DEFAULT_SYSTEM_SETTINGS.initialized),
        siteName: String(map.get('site.name') ?? DEFAULT_SYSTEM_SETTINGS.siteName),
        siteDescription: String(map.get('site.description') ?? DEFAULT_SYSTEM_SETTINGS.siteDescription),
        maintenanceMode:
          typeof map.get('site.maintenanceMode') === 'boolean'
            ? (map.get('site.maintenanceMode') as boolean)
            : DEFAULT_SYSTEM_SETTINGS.maintenanceMode,
        maintenanceNotice: String(
          map.get('site.maintenanceNotice') ?? DEFAULT_SYSTEM_SETTINGS.maintenanceNotice,
        ),
        footerNote: String(map.get('site.footerNote') ?? DEFAULT_SYSTEM_SETTINGS.footerNote),
        allowRegistration: Boolean(
          map.get('auth.allowRegistration') ?? DEFAULT_SYSTEM_SETTINGS.allowRegistration,
        ),
        requireTokenForMcp: Boolean(
          map.get('auth.requireTokenForMcp') ?? DEFAULT_SYSTEM_SETTINGS.requireTokenForMcp,
        ),
        anonymousRateLimit: Number(
          map.get('rateLimit.anonymous') ?? DEFAULT_SYSTEM_SETTINGS.anonymousRateLimit,
        ),
        keyedRateLimit: Number(
          map.get('rateLimit.keyed') ?? DEFAULT_SYSTEM_SETTINGS.keyedRateLimit,
        ),
        proxyAllowHosts: parseJson<string[]>(
          map.get('scraping.proxyAllowHosts'),
          DEFAULT_SYSTEM_SETTINGS.proxyAllowHosts,
        ),
        govCnEnabled: Boolean(
          map.get('scraping.govCnEnabled') ?? DEFAULT_SYSTEM_SETTINGS.govCnEnabled,
        ),
        defaultYears: parseJson<number[]>(
          map.get('scraping.defaultYears'),
          DEFAULT_SYSTEM_SETTINGS.defaultYears,
        ),
      };
    },
    async saveSystemSettings(patch: Partial<SystemSettings>, updatedBy: string | null): Promise<SystemSettings> {
      const mapping: Array<[keyof SystemSettings, string]> = [
        ['initialized', 'system.initialized'], ['siteName', 'site.name'],
        ['siteDescription', 'site.description'],
        ['maintenanceMode', 'site.maintenanceMode'],
        ['maintenanceNotice', 'site.maintenanceNotice'],
        ['footerNote', 'site.footerNote'], ['allowRegistration', 'auth.allowRegistration'],
        ['requireTokenForMcp', 'auth.requireTokenForMcp'], ['anonymousRateLimit', 'rateLimit.anonymous'],
        ['keyedRateLimit', 'rateLimit.keyed'], ['proxyAllowHosts', 'scraping.proxyAllowHosts'],
        ['govCnEnabled', 'scraping.govCnEnabled'], ['defaultYears', 'scraping.defaultYears'],
      ];
      await this.transaction(async () => {
        for (const [prop, key] of mapping) {
          if (patch[prop] !== undefined) {
            await q(`INSERT INTO system_settings (\`key\`, \`value\`, updated_by) VALUES (?, ?, ?)
              ON DUPLICATE KEY UPDATE \`value\`=VALUES(\`value\`), updated_by=VALUES(updated_by), updated_at=CURRENT_TIMESTAMP`,
              [key, JSON.stringify(patch[prop]), updatedBy]);
          }
        }
      });
      return this.getSystemSettings();
    },
    async insertAuditLog(entry: { id: string; actorId: string | null; actorName: string | null; action: string; targetType?: string | null; targetId?: string | null; detail?: string | null }): Promise<void> {
      await q('INSERT INTO audit_logs (id, actor_id, actor_name, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?)', [entry.id, entry.actorId, entry.actorName, entry.action, entry.targetType ?? null, entry.targetId ?? null, entry.detail ?? null]);
    },
    async listAuditLogs(limit = 100): Promise<AuditLog[]> {
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?`,
        [limit],
      );
      return rows.map((r) => ({
        id: String(r.id),
        actorId: (r.actor_id as string | null) ?? null,
        actorName: (r.actor_name as string | null) ?? null,
        action: String(r.action),
        targetType: (r.target_type as string | null) ?? null,
        targetId: (r.target_id as string | null) ?? null,
        detail: (r.detail as string | null) ?? null,
        createdAt: toIsoString(r.created_at),
      }));
    },
    /** 带筛选与分页的审计日志（后台「操作日志」用）。 */
    async searchAuditLogs(filter: AuditQuery): Promise<{ logs: AuditLog[]; total: number }> {
      const where: string[] = [];
      const params: unknown[] = [];
      if (filter.action) {
        where.push('action = ?');
        params.push(filter.action);
      }
      if (filter.actor) {
        where.push('(actor_name LIKE ? OR actor_id LIKE ?)');
        const like = `%${filter.actor}%`;
        params.push(like, like);
      }
      if (filter.from) {
        where.push('created_at >= ?');
        params.push(toMysqlDatetime(filter.from));
      }
      if (filter.to) {
        where.push('created_at <= ?');
        params.push(toMysqlDatetime(filter.to));
      }
      const clause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : '';
      const countRows = await q<Array<{ count: number }>>(
        `SELECT COUNT(*) AS count FROM audit_logs${clause}`,
        params,
      );
      const rows = await q<Array<Record<string, unknown>>>(
        `SELECT * FROM audit_logs${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, filter.limit ?? 50, filter.offset ?? 0],
      );
      return {
        total: Number(countRows[0]?.count ?? 0),
        logs: rows.map((r) => ({
          id: String(r.id),
          actorId: (r.actor_id as string | null) ?? null,
          actorName: (r.actor_name as string | null) ?? null,
          action: String(r.action),
          targetType: (r.target_type as string | null) ?? null,
          targetId: (r.target_id as string | null) ?? null,
          detail: (r.detail as string | null) ?? null,
          createdAt: toIsoString(r.created_at),
        })),
      };
    },
    async countLeads(): Promise<number> {
      const rows = await q<Array<{ count: number }>>('SELECT COUNT(*) AS count FROM leads');
      return Number(rows[0]?.count ?? 0);
    },
    async listPensionBases(): Promise<PensionBase[]> {
      const rows = await q<Array<Record<string, unknown>>>('SELECT * FROM pension_bases ORDER BY region_code');
      return rows.map((r) => ({
        regionCode: String(r.region_code), regionName: String(r.region_name), year: Number(r.year),
        wageBase: Number(r.wage_base), transitionCoeff: Number(r.transition_coeff),
        source: r.source as PensionBase['source'], sourceUrl: (r.source_url as string | null) ?? null,
        note: (r.note as string | null) ?? null, updatedAt: toIsoString(r.updated_at),
      }));
    },
    async getPensionBase(regionCode: string): Promise<PensionBase | null> {
      const rows = await q<Array<Record<string, unknown>>>('SELECT * FROM pension_bases WHERE region_code=? LIMIT 1', [regionCode]);
      const r = rows[0];
      if (!r) return null;
      return {
        regionCode: String(r.region_code), regionName: String(r.region_name), year: Number(r.year),
        wageBase: Number(r.wage_base), transitionCoeff: Number(r.transition_coeff),
        source: r.source as PensionBase['source'], sourceUrl: (r.source_url as string | null) ?? null,
        note: (r.note as string | null) ?? null, updatedAt: toIsoString(r.updated_at),
      };
    },
    async upsertPensionBase(entry: Omit<PensionBase, 'updatedAt'>): Promise<PensionBase> {
      await q(`INSERT INTO pension_bases (region_code, region_name, year, wage_base, transition_coeff, source, source_url, note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE region_name=VALUES(region_name), year=VALUES(year), wage_base=VALUES(wage_base), transition_coeff=VALUES(transition_coeff), source=VALUES(source), source_url=VALUES(source_url), note=VALUES(note), updated_at=CURRENT_TIMESTAMP`, [entry.regionCode, entry.regionName, entry.year, entry.wageBase, entry.transitionCoeff, entry.source, entry.sourceUrl, entry.note]);
      const result = await this.getPensionBase(entry.regionCode);
      if (!result) throw new Error('保存养老金基数后读取失败');
      return result;
    },
    async createUserRecord(entry: { id: string; userId: string; kind: UserSavedRecord['kind']; title: string; inputJson: string; resultJson: string }): Promise<UserSavedRecord> {
      await q('INSERT INTO user_records (id, user_id, kind, title, input_json, result_json) VALUES (?, ?, ?, ?, ?, ?)', [entry.id, entry.userId, entry.kind, entry.title, entry.inputJson, entry.resultJson]);
      const rows = await q<Array<Record<string, unknown>>>('SELECT * FROM user_records WHERE id=? LIMIT 1', [entry.id]);
      const r = rows[0]!;
      return { id: String(r.id), userId: String(r.user_id), kind: r.kind as UserSavedRecord['kind'], title: String(r.title), inputJson: String(r.input_json), resultJson: String(r.result_json), createdAt: toIsoString(r.created_at) };
    },
    async listUserRecords(userId: string, limit = 100): Promise<UserSavedRecord[]> {
      const rows = await q<Array<Record<string, unknown>>>('SELECT * FROM user_records WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT ?', [userId, limit]);
      return rows.map((r) => ({ id: String(r.id), userId: String(r.user_id), kind: r.kind as UserSavedRecord['kind'], title: String(r.title), inputJson: String(r.input_json), resultJson: String(r.result_json), createdAt: toIsoString(r.created_at) }));
    },
    async countUserRecords(userId: string): Promise<number> {
      const rows = await q<Array<{ count: number }>>(
        'SELECT COUNT(*) AS count FROM user_records WHERE user_id = ?',
        [userId],
      );
      return Number(rows[0]?.count ?? 0);
    },
    async deleteUserRecord(id: string, userId: string): Promise<boolean> {
      const result = await q<{ affectedRows?: number }>('DELETE FROM user_records WHERE id=? AND user_id=?', [id, userId]);
      return Number(result.affectedRows ?? 0) > 0;
    },
  };
}
