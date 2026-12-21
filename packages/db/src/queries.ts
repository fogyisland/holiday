import type Database from 'better-sqlite3';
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
    // Sessions
    insertSession: db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (@token, @userId, @expiresAt)
    `),
    getSession: db.prepare<[string]>(`SELECT * FROM sessions WHERE token = ?`),
    deleteSession: db.prepare<[string]>(`DELETE FROM sessions WHERE token = ?`),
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
    /* ---------- Sessions ---------- */
    createSession(token: string, userId: string, expiresAt: string): void {
      stmts.insertSession.run({ token, userId, expiresAt });
    },
    getSession(token: string): SessionRecord | null {
      const row = stmts.getSession.get(token) as SessionRow | undefined;
      if (!row) return null;
      return {
        token: row.token,
        userId: row.user_id,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      };
    },
    deleteSession(token: string): void {
      stmts.deleteSession.run(token);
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