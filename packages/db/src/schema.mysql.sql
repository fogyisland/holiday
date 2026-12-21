-- Holiday 平台 MySQL 8+ 全量建表脚本（utf8mb4 / InnoDB）
-- 覆盖：节假日、黄历、星座、传统节日元数据、线索、用户、会话、Token 审批、系统设置与审计日志

CREATE TABLE IF NOT EXISTS days (
  date VARCHAR(10) PRIMARY KEY,
  year INT NOT NULL,
  is_legal_holiday TINYINT(1) NOT NULL DEFAULT 0,
  is_observed_off TINYINT(1) NOT NULL DEFAULT 0,
  is_makeup_work TINYINT(1) NOT NULL DEFAULT 0,
  holiday_name VARCHAR(64) NULL,
  day_type ENUM('work', 'rest', 'legal') NOT NULL,
  pay_multiplier DOUBLE NOT NULL,
  source ENUM('official', 'computed', 'manual') NOT NULL,
  source_url VARCHAR(512) NULL,
  notes TEXT NULL,
  generated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_days_year (year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS almanac (
  date VARCHAR(10) PRIMARY KEY,
  lunar_year VARCHAR(16) NULL,
  lunar_month INT NULL,
  lunar_day INT NULL,
  month_zh VARCHAR(16) NULL,
  day_zh VARCHAR(16) NULL,
  ganzhi_year VARCHAR(16) NULL,
  ganzhi_month VARCHAR(16) NULL,
  ganzhi_day VARCHAR(16) NULL,
  yi JSON NULL,
  ji JSON NULL,
  chong VARCHAR(128) NULL,
  xingxiu VARCHAR(128) NULL,
  jishen JSON NULL,
  xiongshen JSON NULL,
  cai_shen VARCHAR(64) NULL,
  xi_shen VARCHAR(64) NULL,
  fu_shen VARCHAR(64) NULL,
  pengzu JSON NULL,
  source VARCHAR(32) NOT NULL DEFAULT 'computed'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS horoscope (
  date VARCHAR(10) NOT NULL,
  sign VARCHAR(32) NOT NULL,
  overall INT NOT NULL,
  love INT NOT NULL,
  career INT NOT NULL,
  wealth INT NOT NULL,
  health INT NOT NULL,
  overall_text TEXT NULL,
  love_text TEXT NULL,
  career_text TEXT NULL,
  wealth_text TEXT NULL,
  health_text TEXT NULL,
  lucky_color VARCHAR(32) NULL,
  lucky_number INT NULL,
  source VARCHAR(32) NOT NULL DEFAULT 'computed',
  PRIMARY KEY (date, sign)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS zodiac_signs (
  sign VARCHAR(32) PRIMARY KEY,
  name_zh VARCHAR(32) NOT NULL,
  name_en VARCHAR(32) NOT NULL,
  date_from VARCHAR(10) NOT NULL,
  date_to VARCHAR(10) NOT NULL,
  element VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS holidays_meta (
  id VARCHAR(64) PRIMARY KEY,
  name_zh VARCHAR(64) NOT NULL,
  name_en VARCHAR(64) NULL,
  description TEXT NULL,
  origin TEXT NULL,
  customs JSON NULL,
  taboos JSON NULL,
  food TEXT NULL,
  greeting TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leads (
  id VARCHAR(64) PRIMARY KEY,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  company VARCHAR(190) NULL,
  phone VARCHAR(64) NULL,
  company_size VARCHAR(64) NULL,
  plan VARCHAR(64) NULL,
  message TEXT NOT NULL,
  source VARCHAR(32) NOT NULL DEFAULT 'web',
  status VARCHAR(32) NOT NULL DEFAULT 'new',
  INDEX idx_leads_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL,
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  INDEX idx_sessions_user_id (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS token_applications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  kind ENUM('api', 'mcp', 'both') NOT NULL,
  name VARCHAR(120) NOT NULL,
  purpose TEXT NOT NULL,
  requested_rate_limit INT NOT NULL DEFAULT 600,
  status ENUM('pending', 'approved', 'rejected', 'revoked') NOT NULL DEFAULT 'pending',
  review_note TEXT NULL,
  reviewed_by VARCHAR(64) NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_token_apps_user_id (user_id),
  INDEX idx_token_apps_status (status),
  CONSTRAINT fk_token_apps_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_tokens (
  id VARCHAR(64) PRIMARY KEY,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  token_prefix VARCHAR(32) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  application_id VARCHAR(64) NULL,
  kind ENUM('api', 'mcp', 'both') NOT NULL,
  name VARCHAR(120) NOT NULL,
  rate_limit INT NOT NULL DEFAULT 600,
  status ENUM('active', 'revoked') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at DATETIME NULL,
  expires_at DATETIME NULL,
  INDEX idx_api_tokens_user_id (user_id),
  INDEX idx_api_tokens_status (status),
  CONSTRAINT fk_api_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_tokens_app FOREIGN KEY (application_id) REFERENCES token_applications(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_settings (
  `key` VARCHAR(128) PRIMARY KEY,
  `value` LONGTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_id VARCHAR(64) NULL,
  actor_name VARCHAR(64) NULL,
  action VARCHAR(64) NOT NULL,
  target_type VARCHAR(64) NULL,
  target_id VARCHAR(128) NULL,
  detail TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_logs_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pension_bases (
  region_code VARCHAR(16) PRIMARY KEY,
  region_name VARCHAR(64) NOT NULL,
  year INT NOT NULL,
  wage_base DOUBLE NOT NULL,
  transition_coeff DOUBLE NOT NULL DEFAULT 0.01,
  source ENUM('official', 'reference', 'manual') NOT NULL DEFAULT 'reference',
  source_url VARCHAR(512) NULL,
  note TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_records (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  kind ENUM('pay', 'pension', 'schedule', 'timetable', 'subjects') NOT NULL,
  title VARCHAR(160) NOT NULL,
  input_json LONGTEXT NOT NULL,
  result_json LONGTEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_records_user_id (user_id),
  CONSTRAINT fk_user_records_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
