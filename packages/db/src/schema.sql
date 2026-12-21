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

-- 商务咨询线索。站点「联系我们」表单的落地表。
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT,
  phone TEXT,
  company_size TEXT,
  plan TEXT,
  message TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'web',
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at);

-- 注册用户（普通用户与管理员）。
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 登录会话。
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

-- MCP 与 API Token 申请记录（审批制）。
CREATE TABLE IF NOT EXISTS token_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('api', 'mcp', 'both')),
  name TEXT NOT NULL,
  purpose TEXT NOT NULL,
  requested_rate_limit INTEGER NOT NULL DEFAULT 600,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  review_note TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_token_apps_user_id ON token_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_token_apps_status ON token_applications(status);

-- 已签发的 API / MCP Token（仅存哈希与前缀）。
CREATE TABLE IF NOT EXISTS api_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT REFERENCES token_applications(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('api', 'mcp', 'both')),
  name TEXT NOT NULL,
  rate_limit INTEGER NOT NULL DEFAULT 600,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  last_used_at TEXT,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_api_tokens_user_id ON api_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_api_tokens_status ON api_tokens(status);

-- 系统设置与初始化状态（键值 JSON）。
CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_by TEXT
);

-- 后台操作与关键事件审计日志。
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

-- 全国 31 省/市基本养老金计发基数与过渡系数。
CREATE TABLE IF NOT EXISTS pension_bases (
  region_code TEXT PRIMARY KEY,
  region_name TEXT NOT NULL,
  year INTEGER NOT NULL,
  wage_base REAL NOT NULL,
  transition_coeff REAL NOT NULL DEFAULT 0.01,
  source TEXT NOT NULL DEFAULT 'reference' CHECK (source IN ('official', 'reference', 'manual')),
  source_url TEXT,
  note TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 登录用户保存的工具查询/测算记录。
CREATE TABLE IF NOT EXISTS user_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('pay', 'pension', 'schedule', 'timetable', 'subjects')),
  title TEXT NOT NULL,
  input_json TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_user_records_user_id ON user_records(user_id);