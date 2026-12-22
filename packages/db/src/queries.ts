import type Database from 'better-sqlite3';
import { sessionKey } from './sessionKey.js';
import type {
  Day,
  Almanac,
  Horoscope,
  ZodiacSign,
  HolidaysMeta,
  Lead,
  DayType,
  Source,
  UserRecord,
  PublicUser,
  UserRole,
  UserStatus,
  SessionRecord,
  TokenApplication,
  TokenKind,
  ApplicationStatus,
  ApiTokenRecord,
  ApiTokenInfo,
  TokenStatus,
  SystemSettings,
  AuditLog,
  PensionBase,
  UserSavedRecord,
  UserRecordKind,
  SessionInfo,
  UserQuery,
  AuditQuery,
} from '@holiday/shared';
import { DEFAULT_SYSTEM_SETTINGS } from '@holiday/shared';

interface DayRow {
  date: string;
  year: number;
  is_legal_holiday: number;
  is_observed_off: number;
  is_makeup_work: number;
  holiday_name: string | null;
  day_type: DayType;
  pay_multiplier: number;
  source: Source;
  source_url: string | null;
  notes: string | null;
}

export function createQueries(db: Database.Database) {
  const stmts = {
    upsertDay: db.prepare<[Day]>(`
      INSERT INTO days (date, year, is_legal_holiday, is_observed_off, is_makeup_work,
                        holiday_name, day_type, pay_multiplier, source, source_url, notes)
      VALUES (@date, @year, @isLegalHoliday, @isObservedOff, @isMakeupWork,
              @holidayName, @dayType, @payMultiplier, @source, @sourceUrl, @notes)
      ON CONFLICT(date) DO UPDATE SET
        year = excluded.year,
        is_legal_holiday = excluded.is_legal_holiday,
        is_observed_off = excluded.is_observed_off,
        is_makeup_work = excluded.is_makeup_work,
        holiday_name = excluded.holiday_name,
        day_type = excluded.day_type,
        pay_multiplier = excluded.pay_multiplier,
        source = excluded.source,
        source_url = excluded.source_url,
        notes = excluded.notes,
        generated_at = datetime('now', 'localtime')
    `),
    getDayByDate: db.prepare<[string]>(`SELECT * FROM days WHERE date = ?`),
    getNextLegalHoliday: db.prepare<[string]>(`SELECT * FROM days WHERE date > ? AND is_legal_holiday = 1 ORDER BY date LIMIT 1`),
    getDaysByYear: db.prepare<[number]>(`SELECT * FROM days WHERE year = ? ORDER BY date`),
    getDaysRange: db.prepare<[string, string]>(`SELECT * FROM days WHERE date BETWEEN ? AND ? ORDER BY date`),
    getAlmanacRange: db.prepare<[string, string]>(`SELECT * FROM almanac WHERE date BETWEEN ? AND ? ORDER BY date`),
    getHoroscopesByDate: db.prepare<[string]>(`SELECT * FROM horoscope WHERE date = ?`),
    getYearSummaries: db.prepare(`
      SELECT year,
        COUNT(*) AS days,
        SUM(CASE WHEN source = 'official' THEN 1 ELSE 0 END) AS official_days,
        SUM(is_legal_holiday) AS legal_days,
        SUM(is_observed_off) AS observed_off_days,
        SUM(is_makeup_work) AS makeup_workdays,
        MAX(CASE WHEN source = 'official' THEN source_url END) AS source_url
      FROM days
      GROUP BY year
      ORDER BY year
    `),
    listYears: db.prepare(`SELECT DISTINCT year FROM days ORDER BY year`),
    upsertAlmanac: db.prepare(`
      INSERT INTO almanac (date, lunar_year, lunar_month, lunar_day, month_zh, day_zh,
                           ganzhi_year, ganzhi_month, ganzhi_day, yi, ji, chong,
                           xingxiu, jishen, xiongshen, cai_shen, xi_shen, fu_shen, pengzu, source)
      VALUES (@date, @lunarYear, @lunarMonth, @lunarDay, @monthZh, @dayZh,
              @ganzhiYear, @ganzhiMonth, @ganzhiDay, @yi, @ji, @chong,
              @xingxiu, @jishen, @xiongshen, @caiShen, @xiShen, @fuShen, @pengzu, @source)
      ON CONFLICT(date) DO UPDATE SET
        lunar_year = excluded.lunar_year,
        lunar_month = excluded.lunar_month,
        lunar_day = excluded.lunar_day,
        yi = excluded.yi,
        ji = excluded.ji,
        chong = excluded.chong,
        xingxiu = excluded.xingxiu,
        jishen = excluded.jishen,
        xiongshen = excluded.xiongshen,
        cai_shen = excluded.cai_shen,
        xi_shen = excluded.xi_shen,
        fu_shen = excluded.fu_shen,
        pengzu = excluded.pengzu,
        source = excluded.source
    `),
    getAlmanac: db.prepare<[string]>(`SELECT * FROM almanac WHERE date = ?`),
    upsertHoroscope: db.prepare(`
      INSERT INTO horoscope (date, sign, overall, love, career, wealth, health,
                             overall_text, love_text, career_text, wealth_text, health_text,
                             lucky_color, lucky_number, source)
      VALUES (@date, @sign, @overall, @love, @career, @wealth, @health,
              @overallText, @loveText, @careerText, @wealthText, @healthText,
              @luckyColor, @luckyNumber, @source)
      ON CONFLICT(date, sign) DO UPDATE SET
        overall = excluded.overall,
        love = excluded.love,
        career = excluded.career,
        wealth = excluded.wealth,
        health = excluded.health,
        overall_text = excluded.overall_text,
        love_text = excluded.love_text,
        career_text = excluded.career_text,
        wealth_text = excluded.wealth_text,
        health_text = excluded.health_text,
        lucky_color = excluded.lucky_color,
        lucky_number = excluded.lucky_number,
        source = excluded.source
    `),
    getHoroscope: db.prepare<[string, string]>(`SELECT * FROM horoscope WHERE date = ? AND sign = ?`),
    getAllZodiacSigns: db.prepare(`SELECT * FROM zodiac_signs ORDER BY rowid`),
    getHolidaysMeta: db.prepare<[string]>(`SELECT * FROM holidays_meta WHERE id = ?`),
    getAllHolidaysMeta: db.prepare(`SELECT * FROM holidays_meta ORDER BY rowid`),
    insertLead: db.prepare(`
      INSERT INTO leads (id, name, email, company, phone, company_size, plan, message, source, status)
      VALUES (@id, @name, @email, @company, @phone, @companySize, @plan, @message, @source, @status)
    `),
    listLeads: db.prepare<[number]>(`SELECT * FROM leads ORDER BY created_at DESC, rowid DESC LIMIT ?`),
    upsertHolidaysMeta: db.prepare(`
      INSERT INTO holidays_meta (id, name_zh, name_en, description, origin, customs, taboos, food, greeting)
      VALUES (@id, @nameZh, @nameEn, @description, @origin, @customs, @taboos, @food, @greeting)
      ON CONFLICT(id) DO UPDATE SET
        name_zh = excluded.name_zh,
        name_en = excluded.name_en,
        description = excluded.description,
        origin = excluded.origin,
        customs = excluded.customs,
        taboos = excluded.taboos,
        food = excluded.food,
        greeting = excluded.greeting
    `),
    // Users
    insertUser: db.prepare(`
      INSERT INTO users (id, username, email, password_hash, role, status)
      VALUES (@id, @username, @email, @passwordHash, @role, @status)
    `),
    getUserById: db.prepare<[string]>(`SELECT * FROM users WHERE id = ?`),
    getUserByUsernameOrEmail: db.prepare<[string, string]>(
      `SELECT * FROM users WHERE username = ? OR email = ?`,
    ),
    listUsers: db.prepare<[number]>(
      `SELECT id, username, email, role, status, created_at, last_login_at FROM users ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    ),
    countUsers: db.prepare(`SELECT COUNT(*) AS count FROM users`),
    updateUserLastLogin: db.prepare<[string]>(`UPDATE users SET last_login_at = datetime('now', 'localtime') WHERE id = ?`),
    updateUserStatus: db.prepare<[UserStatus, string]>(`UPDATE users SET status = ? WHERE id = ?`),
    updateUserRole: db.prepare<[UserRole, string]>(`UPDATE users SET role = ? WHERE id = ?`),
    updateUserPassword: db.prepare<[string, string]>(
      `UPDATE users SET password_hash = ? WHERE id = ?`,
    ),
    // Sessions
    insertSession: db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (@token, @userId, @expiresAt)
    `),
    getSession: db.prepare<[string]>(`SELECT * FROM sessions WHERE token = ?`),
    deleteSession: db.prepare<[string]>(`DELETE FROM sessions WHERE token = ?`),
    deleteSessionsByUser: db.prepare<[string]>(`DELETE FROM sessions WHERE user_id = ?`),
    deleteSessionsByPrefix: db.prepare<[string]>(`DELETE FROM sessions WHERE token LIKE ?`),
    deleteExpiredSessions: db.prepare<[string]>(`DELETE FROM sessions WHERE expires_at <= ?`),
    // Token applications
    insertApplication: db.prepare(`
      INSERT INTO token_applications (id, user_id, kind, name, purpose, requested_rate_limit, status)
      VALUES (@id, @userId, @kind, @name, @purpose, @requestedRateLimit, @status)
    `),
    getApplicationById: db.prepare<[string]>(`
      SELECT a.*, u.username, u.email
      FROM token_applications a
      JOIN users u ON u.id = a.user_id
      WHERE a.id = ?
    `),
    listApplicationsByUser: db.prepare<[string]>(`
      SELECT a.*, u.username, u.email
      FROM token_applications a
      JOIN users u ON u.id = a.user_id
      WHERE a.user_id = ?
      ORDER BY a.created_at DESC, a.rowid DESC
    `),
    listApplicationsAll: db.prepare<[number]>(`
      SELECT a.*, u.username, u.email
      FROM token_applications a
      JOIN users u ON u.id = a.user_id
      ORDER BY a.created_at DESC, a.rowid DESC
      LIMIT ?
    `),
    listApplicationsByStatus: db.prepare<[ApplicationStatus, number]>(`
      SELECT a.*, u.username, u.email
      FROM token_applications a
      JOIN users u ON u.id = a.user_id
      WHERE a.status = ?
      ORDER BY a.created_at DESC, a.rowid DESC
      LIMIT ?
    `),
    updateApplicationReview: db.prepare(`
      UPDATE token_applications
      SET status = @status, review_note = @reviewNote, reviewed_by = @reviewedBy, reviewed_at = datetime('now', 'localtime')
      WHERE id = @id
    `),
    countPendingApplications: db.prepare(`SELECT COUNT(*) AS count FROM token_applications WHERE status = 'pending'`),
    // API tokens
    insertApiToken: db.prepare(`
      INSERT INTO api_tokens (id, token_hash, token_prefix, user_id, application_id, kind, name, rate_limit, status, expires_at)
      VALUES (@id, @tokenHash, @tokenPrefix, @userId, @applicationId, @kind, @name, @rateLimit, @status, @expiresAt)
    `),
    getApiTokenByHash: db.prepare<[string]>(`SELECT * FROM api_tokens WHERE token_hash = ?`),
    getApiTokenById: db.prepare<[string]>(`SELECT * FROM api_tokens WHERE id = ?`),
    listTokensByUser: db.prepare<[string]>(`
      SELECT t.id, t.token_prefix, t.user_id, u.username, t.application_id, t.kind, t.name, t.rate_limit, t.status, t.created_at, t.last_used_at, t.expires_at
      FROM api_tokens t
      JOIN users u ON u.id = t.user_id
      WHERE t.user_id = ?
      ORDER BY t.created_at DESC, t.rowid DESC
    `),
    listAllTokens: db.prepare<[number]>(`
      SELECT t.id, t.token_prefix, t.user_id, u.username, t.application_id, t.kind, t.name, t.rate_limit, t.status, t.created_at, t.last_used_at, t.expires_at
      FROM api_tokens t
      JOIN users u ON u.id = t.user_id
      ORDER BY t.created_at DESC, t.rowid DESC
      LIMIT ?
    `),
    revokeApiToken: db.prepare<[string]>(`UPDATE api_tokens SET status = 'revoked' WHERE id = ?`),
    touchApiTokenUsed: db.prepare<[string]>(`UPDATE api_tokens SET last_used_at = datetime('now', 'localtime') WHERE id = ?`),
    countActiveTokens: db.prepare(`SELECT COUNT(*) AS count FROM api_tokens WHERE status = 'active'`),
    // Settings
    getSetting: db.prepare<[string]>(`SELECT key, value, updated_at, updated_by FROM system_settings WHERE key = ?`),
    listSettings: db.prepare(`SELECT key, value, updated_at, updated_by FROM system_settings ORDER BY key`),
    upsertSetting: db.prepare(`
      INSERT INTO system_settings (key, value, updated_by, updated_at)
      VALUES (@key, @value, @updatedBy, datetime('now', 'localtime'))
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_by = excluded.updated_by,
        updated_at = datetime('now', 'localtime')
    `),
    /** 插入一行（若不存在）——用于初始化时确保 key 存在，且**不**覆盖已有值。 */
    insertSettingIfAbsent: db.prepare(`
      INSERT INTO system_settings (key, value, updated_by, updated_at)
      VALUES (@key, @value, @updatedBy, datetime('now', 'localtime'))
      ON CONFLICT(key) DO NOTHING
    `),
    /**
     * 条件更新：只有当 `system.initialized` 还不是 true 时才置为 true。
     *
     * `changes` 为 1 表示抢锁成功，为 0 表示已经有别人抢了 ——
     * 这就是并发初始化只会有一个赢的依据。
     */
    claimInitialization: db.prepare(`
      UPDATE system_settings
         SET value = @value, updated_by = @updatedBy, updated_at = datetime('now', 'localtime')
       WHERE key = @key AND (value IS NULL OR value != @value)
    `),
    // Audit logs
    insertAuditLog: db.prepare(`
      INSERT INTO audit_logs (id, actor_id, actor_name, action, target_type, target_id, detail)
      VALUES (@id, @actorId, @actorName, @action, @targetType, @targetId, @detail)
    `),
    listAuditLogs: db.prepare<[number]>(`SELECT * FROM audit_logs ORDER BY created_at DESC, rowid DESC LIMIT ?`),
    countLeads: db.prepare(`SELECT COUNT(*) AS count FROM leads`),
    listPensionBases: db.prepare(`SELECT * FROM pension_bases ORDER BY region_code`),
    getPensionBase: db.prepare<[string]>(`SELECT * FROM pension_bases WHERE region_code = ?`),
    upsertPensionBase: db.prepare(`
      INSERT INTO pension_bases (region_code, region_name, year, wage_base, transition_coeff, source, source_url, note, updated_at)
      VALUES (@regionCode, @regionName, @year, @wageBase, @transitionCoeff, @source, @sourceUrl, @note, datetime('now', 'localtime'))
      ON CONFLICT(region_code) DO UPDATE SET
        region_name = excluded.region_name,
        year = excluded.year,
        wage_base = excluded.wage_base,
        transition_coeff = excluded.transition_coeff,
        source = excluded.source,
        source_url = excluded.source_url,
        note = excluded.note,
        updated_at = datetime('now', 'localtime')
    `),
    insertUserRecord: db.prepare(`
      INSERT INTO user_records (id, user_id, kind, title, input_json, result_json)
      VALUES (@id, @userId, @kind, @title, @inputJson, @resultJson)
    `),
    getUserRecordById: db.prepare<[string]>(`SELECT * FROM user_records WHERE id = ?`),
    listUserRecords: db.prepare<[string, number]>(
      `SELECT * FROM user_records WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    ),
    countUserRecords: db.prepare<[string]>(
      `SELECT COUNT(*) AS count FROM user_records WHERE user_id = ?`,
    ),
    deleteUserRecord: db.prepare<[string, string]>(`DELETE FROM user_records WHERE id = ? AND user_id = ?`),
  };

  return {
    close(): void {
      db.close();
    },
    /**
     * 在一个事务里执行多条语句。
     *
     * 采集「一整年」的 days/almanac/horoscope 必须原子提交：分别持久化的话，
     * 后半段失败会留下半次年数据。也用于后台假日刷新/导入——逐条 upsert
     * 中间报错会让该年既有 official 数据处于混合状态。
     */
    /**
     * **抢占**系统初始化权：把 `system.initialized` 从 false 改成 true，
     * 只有一个调用者能成功。
     *
     * 返回 true 表示「你是第一个抢占成功的」。
     *
     * ## 为什么需要它
     *
     * 初始化接口过去是「先查 `countUsers() > 0`，再 `createUser`」，
     * 两步之间有 await：两个并发请求**都**可能查到「还没有用户」，
     * 于是**创建出两个 role='admin' 的账号**，各自拿到一个管理员会话。
     *
     * 改成「条件更新 + 事务」后，第二个请求的 `UPDATE ... WHERE value != 'true'`
     * 会影响 0 行 → 返回 false → 409。
     *
     * 必须在**事务里**调用（连同建管理员），否则「标记已初始化」成功但
     * 建用户失败，系统就卡在一个「已初始化但没有管理员」的状态。
     */
    claimInitialization(updatedBy: string): boolean {
      // 先确保这一行存在（值恒为 false），再条件更新抢锁。
      stmts.insertSettingIfAbsent.run({
        key: 'system.initialized',
        value: JSON.stringify(false),
        updatedBy,
      });
      const result = stmts.claimInitialization.run({
        value: JSON.stringify(true),
        updatedBy,
        key: 'system.initialized',
      });
      return result.changes > 0;
    },
    transaction<T>(fn: () => T): T {
      return db.transaction(fn)();
    },
    /** 某年已有的数据来源集合，用于防止推算值覆盖官方/人工数据。 */
    getYearSources(year: number): string[] {
      const rows = db
        .prepare<[number]>(`SELECT DISTINCT source FROM days WHERE year = ?`)
        .all(year) as Array<{ source: string }>;
      return rows.map((r) => r.source);
    },
    upsertDay(day: Day): void {
      stmts.upsertDay.run({
        ...day,
        isLegalHoliday: day.isLegalHoliday ? 1 : 0,
        isObservedOff: day.isObservedOff ? 1 : 0,
        isMakeupWork: day.isMakeupWork ? 1 : 0,
      } as unknown as Day);
    },
    /** 批量写入年度种子（初始化第 4 页一次性同步完成，避免上万次异步往返）。 */
    bulkUpsertYearData(payload: {
      days: Day[];
      almanac: Almanac[];
      horoscope: Horoscope[];
    }): void {
      for (const day of payload.days) {
        stmts.upsertDay.run({
          ...day,
          isLegalHoliday: day.isLegalHoliday ? 1 : 0,
          isObservedOff: day.isObservedOff ? 1 : 0,
          isMakeupWork: day.isMakeupWork ? 1 : 0,
        } as unknown as Day);
      }
      for (const row of payload.almanac) {
        const bind: AlmanacBind = {
          ...row,
          yi: JSON.stringify(row.yi),
          ji: JSON.stringify(row.ji),
          jishen: JSON.stringify(row.jishen),
          xiongshen: JSON.stringify(row.xiongshen),
          pengzu: JSON.stringify(row.pengzu),
        };
        stmts.upsertAlmanac.run(bind);
      }
      for (const row of payload.horoscope) {
        stmts.upsertHoroscope.run(row);
      }
    },
    getDayByDate(date: string): Day | null {
      const row = stmts.getDayByDate.get(date) as DayRow | undefined;
      return row ? rowToDay(row) : null;
    },
    getNextLegalHoliday(afterDate: string): Day | null {
      const row = stmts.getNextLegalHoliday.get(afterDate) as DayRow | undefined;
      return row ? rowToDay(row) : null;
    },
    getDaysByYear(year: number): Day[] {
      const rows = stmts.getDaysByYear.all(year) as DayRow[];
      return rows.map(rowToDay);
    },
    /** 数据库里已有数据的年份（升序）。 */
    listYears(): number[] {
      const rows = stmts.listYears.all() as Array<{ year: number }>;
      return rows.map((r) => r.year);
    },
    getDaysRange(from: string, to: string): Day[] {
      const rows = stmts.getDaysRange.all(from, to) as DayRow[];
      return rows.map(rowToDay);
    },
    /** 区间内的黄历：一次查询取回，避免逐日 N 次查询。 */
    getAlmanacRange(from: string, to: string): Almanac[] {
      const rows = stmts.getAlmanacRange.all(from, to) as AlmanacRow[];
      return rows.map(rowToAlmanac);
    },
    /** 某天全部星座运势：一次查询取回，避免 12 次单条查询。 */
    getHoroscopesByDate(date: string): Horoscope[] {
      const rows = stmts.getHoroscopesByDate.all(date) as HoroscopeRow[];
      return rows.map(rowToHoroscope);
    },
    /** 各年份数据概况：一次聚合查询，供后台总览与状态页使用。 */
    getYearSummaries(): Array<{
      year: number;
      days: number;
      officialDays: number;
      legalDays: number;
      observedOffDays: number;
      makeupWorkdays: number;
      sourceUrl: string | null;
    }> {
      const rows = stmts.getYearSummaries.all() as Array<{
        year: number;
        days: number;
        official_days: number | null;
        legal_days: number | null;
        observed_off_days: number | null;
        makeup_workdays: number | null;
        source_url: string | null;
      }>;
      return rows.map((r) => ({
        year: Number(r.year),
        days: Number(r.days),
        officialDays: Number(r.official_days ?? 0),
        legalDays: Number(r.legal_days ?? 0),
        observedOffDays: Number(r.observed_off_days ?? 0),
        makeupWorkdays: Number(r.makeup_workdays ?? 0),
        sourceUrl: r.source_url,
      }));
    },
    upsertAlmanac(row: Almanac): void {
      const payload: AlmanacBind = {
        ...row,
        yi: JSON.stringify(row.yi),
        ji: JSON.stringify(row.ji),
        jishen: JSON.stringify(row.jishen),
        xiongshen: JSON.stringify(row.xiongshen),
        pengzu: JSON.stringify(row.pengzu),
      };
      stmts.upsertAlmanac.run(payload);
    },
    getAlmanac(date: string): Almanac | null {
      const row = stmts.getAlmanac.get(date) as AlmanacRow | undefined;
      return row ? rowToAlmanac(row) : null;
    },
    upsertHoroscope(row: Horoscope): void {
      stmts.upsertHoroscope.run(row);
    },
    getHoroscope(date: string, sign: string): Horoscope | null {
      const row = stmts.getHoroscope.get(date, sign) as HoroscopeRow | undefined;
      return row ? rowToHoroscope(row) : null;
    },
    getAllZodiacSigns(): ZodiacSign[] {
      const rows = stmts.getAllZodiacSigns.all() as ZodiacSignRow[];
      return rows.map(rowToZodiacSign);
    },
    getHolidaysMeta(id: string): HolidaysMeta | null {
      const row = stmts.getHolidaysMeta.get(id) as HolidaysMetaRow | undefined;
      return row ? rowToHolidaysMeta(row) : null;
    },
    getAllHolidaysMeta(): HolidaysMeta[] {
      const rows = stmts.getAllHolidaysMeta.all() as HolidaysMetaRow[];
      return rows.map(rowToHolidaysMeta);
    },
    insertLead(lead: Lead): void {
      stmts.insertLead.run({
        id: lead.id,
        name: lead.name,
        email: lead.email,
        company: lead.company,
        phone: lead.phone,
        companySize: lead.companySize,
        plan: lead.plan,
        message: lead.message,
        source: lead.source,
        status: lead.status,
      });
    },
    listLeads(limit: number): Lead[] {
      const rows = stmts.listLeads.all(limit) as LeadRow[];
      return rows.map(rowToLead);
    },
    upsertHolidaysMeta(meta: HolidaysMeta): void {
      stmts.upsertHolidaysMeta.run({
        ...meta,
        customs: JSON.stringify(meta.customs),
        taboos: JSON.stringify(meta.taboos),
      });
    },
    /* ---------- Users ---------- */
    createUser(input: {
      id: string;
      username: string;
      email: string;
      passwordHash: string;
      role?: UserRole;
      status?: UserStatus;
    }): PublicUser {
      stmts.insertUser.run({
        id: input.id,
        username: input.username,
        email: input.email,
        passwordHash: input.passwordHash,
        role: input.role ?? 'user',
        status: input.status ?? 'active',
      });
      const created = stmts.getUserById.get(input.id) as UserRow;
      return rowToPublicUser(created);
    },
    getUserById(id: string): UserRecord | null {
      const row = stmts.getUserById.get(id) as UserRow | undefined;
      return row ? rowToUserRecord(row) : null;
    },
    getUserByLogin(login: string): UserRecord | null {
      const row = stmts.getUserByUsernameOrEmail.get(login, login) as UserRow | undefined;
      return row ? rowToUserRecord(row) : null;
    },
    listUsers(limit = 200): PublicUser[] {
      const rows = stmts.listUsers.all(limit) as UserRow[];
      return rows.map(rowToPublicUser);
    },
    /**
     * 带筛选与分页的用户列表。
     *
     * 后台「用户管理」要能按关键字搜、按角色/状态筛，还要能翻页 ——
     * 只取前 200 条然后在前端筛是不行的（数据量大时用户根本找不到自己）。
     */
    searchUsers(filter: UserQuery): { users: PublicUser[]; total: number } {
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
      const total = (
        db.prepare(`SELECT COUNT(*) AS count FROM users${clause}`).get(...params) as {
          count: number;
        }
      ).count;
      const rows = db
        .prepare(
          `SELECT id, username, email, role, status, created_at, last_login_at
             FROM users${clause}
             ORDER BY created_at DESC, rowid DESC
             LIMIT ? OFFSET ?`,
        )
        .all(...params, filter.limit ?? 50, filter.offset ?? 0) as UserRow[];
      return { users: rows.map(rowToPublicUser), total };
    },
    /** 活跃会话列表（含用户名），供后台「会话管理」展示与强制下线。 */
    listActiveSessions(): SessionInfo[] {
      const rows = db
        .prepare(
          `SELECT s.token, s.user_id, s.created_at, s.expires_at, u.username, u.email
             FROM sessions s
             LEFT JOIN users u ON u.id = s.user_id
            ORDER BY s.created_at DESC`,
        )
        .all() as Array<{
        token: string;
        user_id: string;
        created_at: string;
        expires_at: string;
        username: string | null;
        email: string | null;
      }>;
      return rows.map((row) => ({
        id: row.token.slice(0, 12),
        userId: row.user_id,
        username: row.username,
        email: row.email,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      }));
    },
    countUsers(): number {
      return (stmts.countUsers.get() as { count: number }).count;
    },
    touchUserLogin(id: string): void {
      stmts.updateUserLastLogin.run(id);
    },
    setUserStatus(id: string, status: UserStatus): void {
      stmts.updateUserStatus.run(status, id);
    },
    setUserRole(id: string, role: UserRole): void {
      stmts.updateUserRole.run(role, id);
    },
    setUserPassword(id: string, passwordHash: string): void {
      stmts.updateUserPassword.run(passwordHash, id);
    },
    /* ---------- Sessions ---------- */
    createSession(token: string, userId: string, expiresAt: string): void {
      // 存哈希而不是原始令牌：数据库泄露不等于会话可用（见 sessionKey.ts）。
      stmts.insertSession.run({ token: sessionKey(token), userId, expiresAt });
    },
    getSession(token: string): SessionRecord | null {
      const row = stmts.getSession.get(sessionKey(token)) as SessionRow | undefined;
      if (!row) return null;
      return {
        token: row.token,
        userId: row.user_id,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      };
    },
    deleteSession(token: string): void {
      stmts.deleteSession.run(sessionKey(token));
    },
    /** 吊销某个用户的**全部**会话（改密码、禁用账号、发现被盗时用）。 */
    deleteSessionsByUser(userId: string): void {
      stmts.deleteSessionsByUser.run(userId);
    },
    /**
     * 按令牌哈希的**前缀**删除会话。
     *
     * 后台「会话管理」只展示哈希前 12 位（不泄露令牌本身），
     * 吊销时用这个前缀定位。
     */
    deleteSessionsByPrefix(prefix: string): void {
      stmts.deleteSessionsByPrefix.run(`${prefix}%`);
    },
    purgeExpiredSessions(): void {
      stmts.deleteExpiredSessions.run(new Date().toISOString());
    },
    /* ---------- Token Applications ---------- */
    createTokenApplication(input: {
      id: string;
      userId: string;
      kind: TokenKind;
      name: string;
      purpose: string;
      requestedRateLimit: number;
    }): TokenApplication {
      stmts.insertApplication.run({
        ...input,
        status: 'pending',
      });
      const row = stmts.getApplicationById.get(input.id) as TokenApplicationRow;
      return rowToTokenApplication(row);
    },
    getTokenApplicationById(id: string): TokenApplication | null {
      const row = stmts.getApplicationById.get(id) as TokenApplicationRow | undefined;
      return row ? rowToTokenApplication(row) : null;
    },
    listUserApplications(userId: string): TokenApplication[] {
      const rows = stmts.listApplicationsByUser.all(userId) as TokenApplicationRow[];
      return rows.map(rowToTokenApplication);
    },
    listApplications(status?: ApplicationStatus, limit = 200): TokenApplication[] {
      const rows = status
        ? (stmts.listApplicationsByStatus.all(status, limit) as TokenApplicationRow[])
        : (stmts.listApplicationsAll.all(limit) as TokenApplicationRow[]);
      return rows.map(rowToTokenApplication);
    },
    reviewTokenApplication(input: {
      id: string;
      status: ApplicationStatus;
      reviewNote: string | null;
      reviewedBy: string | null;
    }): TokenApplication | null {
      stmts.updateApplicationReview.run(input);
      const row = stmts.getApplicationById.get(input.id) as TokenApplicationRow | undefined;
      return row ? rowToTokenApplication(row) : null;
    },
    countPendingApplications(): number {
      return (stmts.countPendingApplications.get() as { count: number }).count;
    },
    /* ---------- API / MCP Tokens ---------- */
    createApiToken(input: {
      id: string;
      tokenHash: string;
      tokenPrefix: string;
      userId: string;
      applicationId: string | null;
      kind: TokenKind;
      name: string;
      rateLimit: number;
      expiresAt: string | null;
    }): ApiTokenInfo {
      stmts.insertApiToken.run({
        ...input,
        status: 'active',
      });
      const row = stmts.getApiTokenById.get(input.id) as ApiTokenRow;
      return rowToApiTokenInfo(row);
    },
    getApiTokenByHash(tokenHash: string): ApiTokenRecord | null {
      const row = stmts.getApiTokenByHash.get(tokenHash) as ApiTokenRow | undefined;
      return row ? rowToApiTokenRecord(row) : null;
    },
    getApiTokenById(id: string): ApiTokenInfo | null {
      const row = stmts.getApiTokenById.get(id) as ApiTokenRow | undefined;
      return row ? rowToApiTokenInfo(row) : null;
    },
    listUserTokens(userId: string): ApiTokenInfo[] {
      const rows = stmts.listTokensByUser.all(userId) as ApiTokenRow[];
      return rows.map(rowToApiTokenInfo);
    },
    listAllTokens(limit = 200): ApiTokenInfo[] {
      const rows = stmts.listAllTokens.all(limit) as ApiTokenRow[];
      return rows.map(rowToApiTokenInfo);
    },
    revokeApiToken(id: string): void {
      stmts.revokeApiToken.run(id);
    },
    touchApiTokenUsed(id: string): void {
      stmts.touchApiTokenUsed.run(id);
    },
    countActiveTokens(): number {
      return (stmts.countActiveTokens.get() as { count: number }).count;
    },
    /* ---------- System Settings ---------- */
    getSystemSettings(): SystemSettings {
      const rows = stmts.listSettings.all() as SettingRow[];
      const map = new Map<string, unknown>();
      for (const row of rows) {
        try {
          map.set(row.key, JSON.parse(row.value));
        } catch {
          map.set(row.key, row.value);
        }
      }
      return {
        initialized:
          typeof map.get('system.initialized') === 'boolean'
            ? (map.get('system.initialized') as boolean)
            : DEFAULT_SYSTEM_SETTINGS.initialized,
        siteName:
          typeof map.get('site.name') === 'string'
            ? (map.get('site.name') as string)
            : DEFAULT_SYSTEM_SETTINGS.siteName,
        siteDescription:
          typeof map.get('site.description') === 'string'
            ? (map.get('site.description') as string)
            : DEFAULT_SYSTEM_SETTINGS.siteDescription,
        maintenanceMode:
          typeof map.get('site.maintenanceMode') === 'boolean'
            ? (map.get('site.maintenanceMode') as boolean)
            : DEFAULT_SYSTEM_SETTINGS.maintenanceMode,
        maintenanceNotice:
          typeof map.get('site.maintenanceNotice') === 'string'
            ? (map.get('site.maintenanceNotice') as string)
            : DEFAULT_SYSTEM_SETTINGS.maintenanceNotice,
        footerNote:
          typeof map.get('site.footerNote') === 'string'
            ? (map.get('site.footerNote') as string)
            : DEFAULT_SYSTEM_SETTINGS.footerNote,
        allowRegistration:
          typeof map.get('auth.allowRegistration') === 'boolean'
            ? (map.get('auth.allowRegistration') as boolean)
            : DEFAULT_SYSTEM_SETTINGS.allowRegistration,
        requireTokenForMcp:
          typeof map.get('auth.requireTokenForMcp') === 'boolean'
            ? (map.get('auth.requireTokenForMcp') as boolean)
            : DEFAULT_SYSTEM_SETTINGS.requireTokenForMcp,
        anonymousRateLimit:
          typeof map.get('rateLimit.anonymous') === 'number'
            ? (map.get('rateLimit.anonymous') as number)
            : DEFAULT_SYSTEM_SETTINGS.anonymousRateLimit,
        keyedRateLimit:
          typeof map.get('rateLimit.keyed') === 'number'
            ? (map.get('rateLimit.keyed') as number)
            : DEFAULT_SYSTEM_SETTINGS.keyedRateLimit,
        proxyAllowHosts: Array.isArray(map.get('scraping.proxyAllowHosts'))
          ? (map.get('scraping.proxyAllowHosts') as string[])
          : DEFAULT_SYSTEM_SETTINGS.proxyAllowHosts,
        govCnEnabled:
          typeof map.get('scraping.govCnEnabled') === 'boolean'
            ? (map.get('scraping.govCnEnabled') as boolean)
            : DEFAULT_SYSTEM_SETTINGS.govCnEnabled,
        defaultYears: Array.isArray(map.get('scraping.defaultYears'))
          ? (map.get('scraping.defaultYears') as number[])
          : DEFAULT_SYSTEM_SETTINGS.defaultYears,
      };
    },
    saveSystemSettings(patch: Partial<SystemSettings>, updatedBy: string | null): SystemSettings {
      const mapping: Array<[keyof SystemSettings, string]> = [
        ['initialized', 'system.initialized'],
        ['siteName', 'site.name'],
        ['siteDescription', 'site.description'],
        ['maintenanceMode', 'site.maintenanceMode'],
        ['maintenanceNotice', 'site.maintenanceNotice'],
        ['footerNote', 'site.footerNote'],
        ['allowRegistration', 'auth.allowRegistration'],
        ['requireTokenForMcp', 'auth.requireTokenForMcp'],
        ['anonymousRateLimit', 'rateLimit.anonymous'],
        ['keyedRateLimit', 'rateLimit.keyed'],
        ['proxyAllowHosts', 'scraping.proxyAllowHosts'],
        ['govCnEnabled', 'scraping.govCnEnabled'],
        ['defaultYears', 'scraping.defaultYears'],
      ];
      for (const [prop, dbKey] of mapping) {
        if (patch[prop] !== undefined) {
          stmts.upsertSetting.run({
            key: dbKey,
            value: JSON.stringify(patch[prop]),
            updatedBy,
          });
        }
      }
      return this.getSystemSettings();
    },
    /* ---------- Audit Logs ---------- */
    insertAuditLog(entry: {
      id: string;
      actorId: string | null;
      actorName: string | null;
      action: string;
      targetType?: string | null;
      targetId?: string | null;
      detail?: string | null;
    }): void {
      stmts.insertAuditLog.run({
        id: entry.id,
        actorId: entry.actorId,
        actorName: entry.actorName,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        detail: entry.detail ?? null,
      });
    },
    listAuditLogs(limit = 100): AuditLog[] {
      const rows = stmts.listAuditLogs.all(limit) as AuditLogRow[];
      return rows.map((row) => ({
        id: row.id,
        actorId: row.actor_id,
        actorName: row.actor_name,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        detail: row.detail,
        createdAt: row.created_at,
      }));
    },
    /**
     * 带筛选与分页的审计日志。
     *
     * 后台「操作日志」要能按动作、按操作人、按时间段筛选 —— 出事之后
     * 「把最近 100 条倒出来自己看」是不够用的。
     */
    searchAuditLogs(filter: AuditQuery): { logs: AuditLog[]; total: number } {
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
        params.push(filter.from);
      }
      if (filter.to) {
        where.push('created_at <= ?');
        params.push(filter.to);
      }
      const clause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : '';
      const total = (
        db.prepare(`SELECT COUNT(*) AS count FROM audit_logs${clause}`).get(...params) as {
          count: number;
        }
      ).count;
      const rows = db
        .prepare(
          `SELECT * FROM audit_logs${clause} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
        )
        .all(...params, filter.limit ?? 50, filter.offset ?? 0) as AuditLogRow[];
      return {
        logs: rows.map((row) => ({
          id: row.id,
          actorId: row.actor_id,
          actorName: row.actor_name,
          action: row.action,
          targetType: row.target_type,
          targetId: row.target_id,
          detail: row.detail,
          createdAt: row.created_at,
        })),
        total,
      };
    },
    countLeads(): number {
      return (stmts.countLeads.get() as { count: number }).count;
    },
    /* ---------- Pension Bases (31 省/市计发基数) ---------- */
    listPensionBases(): PensionBase[] {
      const rows = stmts.listPensionBases.all() as PensionBaseRow[];
      return rows.map(rowToPensionBase);
    },
    getPensionBase(regionCode: string): PensionBase | null {
      const row = stmts.getPensionBase.get(regionCode) as PensionBaseRow | undefined;
      return row ? rowToPensionBase(row) : null;
    },
    upsertPensionBase(entry: Omit<PensionBase, 'updatedAt'>): PensionBase {
      stmts.upsertPensionBase.run(entry);
      const updated = stmts.getPensionBase.get(entry.regionCode) as PensionBaseRow;
      return rowToPensionBase(updated);
    },
    /* ---------- User Saved Records ---------- */
    createUserRecord(entry: {
      id: string;
      userId: string;
      kind: UserRecordKind;
      title: string;
      inputJson: string;
      resultJson: string;
    }): UserSavedRecord {
      stmts.insertUserRecord.run(entry);
      const row = stmts.getUserRecordById.get(entry.id) as UserSavedRecordRow;
      return rowToUserSavedRecord(row);
    },
    listUserRecords(userId: string, limit = 100): UserSavedRecord[] {
      const rows = stmts.listUserRecords.all(userId, limit) as UserSavedRecordRow[];
      return rows.map(rowToUserSavedRecord);
    },
    countUserRecords(userId: string): number {
      return (stmts.countUserRecords.get(userId) as { count: number }).count;
    },
    deleteUserRecord(id: string, userId: string): boolean {
      return stmts.deleteUserRecord.run(id, userId).changes > 0;
    },
  };
}

interface ZodiacSignRow {
  sign: string;
  name_zh: string;
  name_en: string;
  date_from: string;
  date_to: string;
  element: string;
}

interface AlmanacRow {
  date: string;
  lunar_year: string | null;
  lunar_month: number | null;
  lunar_day: number | null;
  month_zh: string | null;
  day_zh: string | null;
  ganzhi_year: string | null;
  ganzhi_month: string | null;
  ganzhi_day: string | null;
  yi: string | null;
  ji: string | null;
  chong: string | null;
  xingxiu: string | null;
  jishen: string | null;
  xiongshen: string | null;
  cai_shen: string | null;
  xi_shen: string | null;
  fu_shen: string | null;
  pengzu: string | null;
  source: string;
}

interface HoroscopeRow {
  date: string;
  sign: string;
  overall: number;
  love: number;
  career: number;
  wealth: number;
  health: number;
  overall_text: string | null;
  love_text: string | null;
  career_text: string | null;
  wealth_text: string | null;
  health_text: string | null;
  lucky_color: string | null;
  lucky_number: number | null;
  source: string;
}

interface HolidaysMetaRow {
  id: string;
  name_zh: string;
  name_en: string | null;
  description: string | null;
  origin: string | null;
  customs: string | null;
  taboos: string | null;
  food: string | null;
  greeting: string | null;
}

interface LeadRow {
  id: string;
  created_at: string;
  name: string;
  email: string;
  company: string | null;
  phone: string | null;
  company_size: string | null;
  plan: string | null;
  message: string;
  source: string;
  status: string;
}

interface AlmanacBind {
  date: string;
  lunarYear: string | null;
  lunarMonth: number | null;
  lunarDay: number | null;
  monthZh: string | null;
  dayZh: string | null;
  ganzhiYear: string | null;
  ganzhiMonth: string | null;
  ganzhiDay: string | null;
  yi: string;
  ji: string;
  chong: string | null;
  xingxiu: string | null;
  jishen: string;
  xiongshen: string;
  caiShen: string | null;
  xiShen: string | null;
  fuShen: string | null;
  pengzu: string;
  source: string;
}

function rowToZodiacSign(row: ZodiacSignRow): ZodiacSign {
  return {
    sign: row.sign,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    dateFrom: row.date_from,
    dateTo: row.date_to,
    element: row.element,
  };
}

function rowToDay(row: DayRow): Day {
  return {
    date: row.date,
    year: row.year,
    isLegalHoliday: row.is_legal_holiday === 1,
    isObservedOff: row.is_observed_off === 1,
    isMakeupWork: row.is_makeup_work === 1,
    holidayName: row.holiday_name,
    dayType: row.day_type,
    payMultiplier: row.pay_multiplier,
    source: row.source,
    sourceUrl: row.source_url,
    notes: row.notes,
  };
}

function rowToAlmanac(row: AlmanacRow): Almanac {
  return {
    date: row.date,
    lunarYear: row.lunar_year,
    lunarMonth: row.lunar_month,
    lunarDay: row.lunar_day,
    monthZh: row.month_zh,
    dayZh: row.day_zh,
    ganzhiYear: row.ganzhi_year,
    ganzhiMonth: row.ganzhi_month,
    ganzhiDay: row.ganzhi_day,
    yi: JSON.parse(row.yi ?? '[]'),
    ji: JSON.parse(row.ji ?? '[]'),
    chong: row.chong,
    xingxiu: row.xingxiu,
    jishen: JSON.parse(row.jishen ?? '[]'),
    xiongshen: JSON.parse(row.xiongshen ?? '[]'),
    caiShen: row.cai_shen,
    xiShen: row.xi_shen,
    fuShen: row.fu_shen,
    pengzu: JSON.parse(row.pengzu ?? '{}'),
    source: row.source as Almanac['source'],
  };
}

function rowToHoroscope(row: HoroscopeRow): Horoscope {
  return {
    date: row.date,
    sign: row.sign,
    overall: row.overall,
    love: row.love,
    career: row.career,
    wealth: row.wealth,
    health: row.health,
    overallText: row.overall_text,
    loveText: row.love_text,
    careerText: row.career_text,
    wealthText: row.wealth_text,
    healthText: row.health_text,
    luckyColor: row.lucky_color,
    luckyNumber: row.lucky_number,
    source: row.source as Horoscope['source'],
  };
}

function rowToHolidaysMeta(row: HolidaysMetaRow): HolidaysMeta {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    description: row.description,
    origin: row.origin,
    customs: JSON.parse(row.customs ?? '[]'),
    taboos: JSON.parse(row.taboos ?? '[]'),
    food: row.food,
    greeting: row.greeting,
  };
}

function rowToLead(row: LeadRow): Lead {
  return {
    id: row.id,
    createdAt: row.created_at,
    name: row.name,
    email: row.email,
    company: row.company,
    phone: row.phone,
    companySize: row.company_size,
    plan: row.plan,
    message: row.message,
    source: row.source,
    status: row.status,
  };
}

interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash?: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
  last_login_at: string | null;
}

interface SessionRow {
  token: string;
  user_id: string;
  created_at: string;
  expires_at: string;
}

interface TokenApplicationRow {
  id: string;
  user_id: string;
  username?: string;
  email?: string;
  kind: TokenKind;
  name: string;
  purpose: string;
  requested_rate_limit: number;
  status: ApplicationStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface ApiTokenRow {
  id: string;
  token_hash?: string;
  token_prefix: string;
  user_id: string;
  username?: string;
  application_id: string | null;
  kind: TokenKind;
  name: string;
  rate_limit: number;
  status: TokenStatus;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
}

interface SettingRow {
  key: string;
  value: string;
  updated_at: string;
  updated_by: string | null;
}

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: string | null;
  created_at: string;
}

function rowToPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

function rowToUserRecord(row: UserRow): UserRecord {
  return {
    ...rowToPublicUser(row),
    passwordHash: row.password_hash ?? '',
  };
}

function rowToTokenApplication(row: TokenApplicationRow): TokenApplication {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    email: row.email,
    kind: row.kind,
    name: row.name,
    purpose: row.purpose,
    requestedRateLimit: row.requested_rate_limit,
    status: row.status,
    reviewNote: row.review_note,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  };
}

function rowToApiTokenInfo(row: ApiTokenRow): ApiTokenInfo {
  return {
    id: row.id,
    tokenPrefix: row.token_prefix,
    userId: row.user_id,
    username: row.username,
    applicationId: row.application_id,
    kind: row.kind,
    name: row.name,
    rateLimit: row.rate_limit,
    status: row.status,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
  };
}

function rowToApiTokenRecord(row: ApiTokenRow): ApiTokenRecord {
  return {
    ...rowToApiTokenInfo(row),
    tokenHash: row.token_hash ?? '',
  };
}

interface PensionBaseRow {
  region_code: string;
  region_name: string;
  year: number;
  wage_base: number;
  transition_coeff: number;
  source: PensionBase['source'];
  source_url: string | null;
  note: string | null;
  updated_at: string;
}

function rowToPensionBase(row: PensionBaseRow): PensionBase {
  return {
    regionCode: row.region_code,
    regionName: row.region_name,
    year: row.year,
    wageBase: row.wage_base,
    transitionCoeff: row.transition_coeff,
    source: row.source,
    sourceUrl: row.source_url,
    note: row.note,
    updatedAt: row.updated_at,
  };
}

interface UserSavedRecordRow {
  id: string;
  user_id: string;
  kind: UserRecordKind;
  title: string;
  input_json: string;
  result_json: string;
  created_at: string;
}

function rowToUserSavedRecord(row: UserSavedRecordRow): UserSavedRecord {
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    title: row.title,
    inputJson: row.input_json,
    resultJson: row.result_json,
    createdAt: row.created_at,
  };
}