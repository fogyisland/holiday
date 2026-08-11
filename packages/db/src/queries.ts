import type Database from 'better-sqlite3';
import type { Day, Almanac, Horoscope, ZodiacSign, HolidaysMeta, DayType, Source } from '@holiday/shared';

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
    getDaysByYear: db.prepare<[number]>(`SELECT * FROM days WHERE year = ? ORDER BY date`),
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
  };

  return {
    close(): void {
      db.close();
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
    getDaysByYear(year: number): Day[] {
      const rows = stmts.getDaysByYear.all(year) as DayRow[];
      return rows.map(rowToDay);
    },
    getDaysRange(from: string, to: string): Day[] {
      const rows = db
        .prepare(`SELECT * FROM days WHERE date BETWEEN ? AND ? ORDER BY date`)
        .all(from, to) as DayRow[];
      return rows.map(rowToDay);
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
    upsertHolidaysMeta(meta: HolidaysMeta): void {
      stmts.upsertHolidaysMeta.run({
        ...meta,
        customs: JSON.stringify(meta.customs),
        taboos: JSON.stringify(meta.taboos),
      });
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