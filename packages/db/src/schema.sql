PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA cache_size = 20000;

CREATE TABLE IF NOT EXISTS days (
  date TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  is_legal_holiday INTEGER NOT NULL DEFAULT 0,
  is_observed_off INTEGER NOT NULL DEFAULT 0,
  is_makeup_work INTEGER NOT NULL DEFAULT 0,
  holiday_name TEXT,
  day_type TEXT NOT NULL CHECK (day_type IN ('work','rest','legal')),
  pay_multiplier REAL NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('official','computed','manual')),
  source_url TEXT,
  notes TEXT,
  generated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_days_year ON days(year);

CREATE TABLE IF NOT EXISTS almanac (
  date TEXT PRIMARY KEY,
  lunar_year TEXT,
  lunar_month INTEGER,
  lunar_day INTEGER,
  month_zh TEXT,
  day_zh TEXT,
  ganzhi_year TEXT,
  ganzhi_month TEXT,
  ganzhi_day TEXT,
  yi TEXT,
  ji TEXT,
  chong TEXT,
  xingxiu TEXT,
  jishen TEXT,
  xiongshen TEXT,
  cai_shen TEXT,
  xi_shen TEXT,
  fu_shen TEXT,
  pengzu TEXT,
  source TEXT NOT NULL DEFAULT 'computed'
);

CREATE TABLE IF NOT EXISTS horoscope (
  date TEXT NOT NULL,
  sign TEXT NOT NULL,
  overall INTEGER NOT NULL,
  love INTEGER NOT NULL,
  career INTEGER NOT NULL,
  wealth INTEGER NOT NULL,
  health INTEGER NOT NULL,
  overall_text TEXT,
  love_text TEXT,
  career_text TEXT,
  wealth_text TEXT,
  health_text TEXT,
  lucky_color TEXT,
  lucky_number INTEGER,
  source TEXT NOT NULL DEFAULT 'computed',
  PRIMARY KEY (date, sign)
);

CREATE TABLE IF NOT EXISTS zodiac_signs (
  sign TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  element TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS holidays_meta (
  id TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT,
  description TEXT,
  origin TEXT,
  customs TEXT,
  taboos TEXT,
  food TEXT,
  greeting TEXT
);