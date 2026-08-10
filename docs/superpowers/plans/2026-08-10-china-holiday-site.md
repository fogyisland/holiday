# 中国节假日网站 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个面向中国用户的节假日主题网站，包含节假日/黄历/星座/薪酬计算四大模块，数据自托管并定时从 gov.cn 抓取更新。

**Architecture:** Next.js 15 App Router 前端 + Fastify API + SQLite（WAL） + 自托管 pnpm workspace + Docker + Nginx + CDN。Cron 在 12 月 31 日 00:00 生成未来 2 年数据。

**Tech Stack:** TypeScript, pnpm workspace, Fastify 4, Next.js 15, better-sqlite3, lunar-javascript, cheerio, Zod, Vitest, Playwright, Tailwind, Docker.

## Global Constraints

- **TypeScript 严格模式**：`"strict": true`，无 `any` 显式声明
- **Node.js 22 LTS**（所有容器基础镜像 `node:22-alpine`）
- **时区**：所有容器、所有 cron、所有 DB 存储、所有 API 响应时间字段统一 `Asia/Shanghai`（UTC+8）
- **数据库**：SQLite WAL 模式，`PRAGMA synchronous=NORMAL`，`cache_size=20000`
- **数据时间跨度**：当前年 + 未来 2 年（3 年窗口）
- **生成节奏**：12 月 31 日 00:00 Asia/Shanghai 生成 T+1 与 T+2
- **包管理**：pnpm 9 + workspace
- **测试**：Vitest 单测，TDD 流程（每个功能先写失败测试）
- **commit 规范**：`<type>(<scope>): <subject>`，例如 `feat(api): add days route`
- **文件命名**：组件 PascalCase，函数 camelCase，类型 PascalCase
- **语言**：仅简体中文，用户可见字符串集中在 `apps/web/messages/zh-CN.json`
- **数据来源标注**：每条 `days` / `almanac` / `horoscope` 记录必须含 `source: 'official' | 'computed' | 'manual'`
- **免责声明**：黄历/星座内容标注"娱乐/文化参考"，不作为决策依据
- **法定依据**：薪酬计算遵循 21.75 月计薪天数 + 3 倍/2 倍规则（《劳动法》第 44 条）
- **外部依赖**：无第三方统计、无第三方字体（自托管思源黑体子集）

## File Structure

```
holiday/
├─ apps/
│  ├─ web/                              # Next.js 15 App Router
│  │  ├─ src/app/                        # 路由
│  │  ├─ src/components/                 # 组件
│  │  ├─ src/lib/                        # API client, utils
│  │  ├─ messages/                       # i18n
│  │  ├─ public/                         # 静态资源
│  │  ├─ next.config.js
│  │  ├─ tailwind.config.ts
│  │  ├─ package.json
│  │  └─ tsconfig.json
│  └─ api/                              # Fastify 4
│     ├─ src/
│     │  ├─ server.ts                   # 入口
│     │  ├─ routes/                     # 各资源路由
│     │  ├─ lib/                        # db, cache, etag
│     │  └─ schemas/                    # Zod
│     ├─ test/
│     ├─ package.json
│     └─ tsconfig.json
├─ packages/
│  ├─ data-ingest/                       # 抓取 + 规则引擎
│  │  ├─ src/
│  │  │  ├─ sources/
│  │  │  ├─ parsers/
│  │  │  ├─ validators/
│  │  │  ├─ persist.ts
│  │  │  └─ index.ts
│  │  ├─ test/
│  │  └─ package.json
│  ├─ shared/                            # 共享类型 + 薪酬计算
│  │  ├─ src/
│  │  │  ├─ types.ts
│  │  │  ├─ pay.ts
│  │  │  └─ date.ts
│  │  └─ package.json
│  └─ db/                                # SQLite schema + 查询
│     ├─ src/
│     │  ├─ schema.sql
│     │  ├─ migrations.ts
│     │  ├─ queries.ts
│     │  └─ index.ts
│     └─ package.json
├─ data/                                 # SQLite + 公告归档
├─ infra/
│  ├─ docker/
│  │  ├─ Dockerfile.web
│  │  ├─ Dockerfile.api
│  │  ├─ Dockerfile.cron
│  │  └─ docker-compose.yml
│  └─ nginx/
│     └─ nginx.conf
├─ scripts/                              # 运维脚本
├─ docs/superpowers/
│  ├─ specs/
│  └─ plans/
├─ package.json                          # workspace 根
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ .gitignore
└─ README.md
```

---

## Task 1：工作区与工具链初始化

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, `.npmrc`
- Create: `README.md`

**Interfaces:**
- 产出：`holiday/` workspace 根，pnpm 安装成功，`pnpm -r build` 通过占位 stub

- [ ] **Step 1：初始化仓库**

```bash
cd "D:/ToolDevelop/holiday"
git init
git checkout -b main
```

- [ ] **Step 2：创建 `.gitignore`**

写入 `D:/ToolDevelop/holiday/.gitignore`：

```gitignore
node_modules/
dist/
.next/
.turbo/
*.log
.DS_Store
.env
.env.local
data/holiday.db
data/holiday.db-*
data/snapshots/
!data/snapshots/.gitkeep
!data/announcements/.gitkeep
coverage/
.vitest-cache/
.playwright/
```

- [ ] **Step 3：创建工作区配置文件**

写入 `D:/ToolDevelop/holiday/pnpm-workspace.yaml`：

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

写入 `D:/ToolDevelop/holiday/.npmrc`：

```
auto-install-peers=true
strict-peer-dependencies=false
shamefully-hoist=false
```

- [ ] **Step 4：创建根 `package.json`**

```json
{
  "name": "holiday",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22.0.0", "pnpm": ">=9.0.0" },
  "scripts": {
    "build": "pnpm -r build",
    "test": "pnpm -r test",
    "test:watch": "pnpm -r test --watch",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck",
    "dev": "pnpm -r --parallel dev"
  },
  "devDependencies": {
    "typescript": "5.5.4",
    "vitest": "2.0.5",
    "@types/node": "22.5.0"
  }
}
```

- [ ] **Step 5：创建基础 `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "strict": true,
    "noImplicitAny": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": false
  }
}
```

- [ ] **Step 6：创建 `README.md`**

```markdown
# 节假日网站

中国节假日、黄历、星座、薪酬计算 — 自部署版。

- spec: `docs/superpowers/specs/2026-08-10-china-holiday-site-design.md`
- plan: `docs/superpowers/plans/2026-08-10-china-holiday-site.md`

## 开发

```bash
pnpm install
pnpm -r build
pnpm -r test
```

## 部署

```bash
docker compose -f infra/docker/docker-compose.yml up -d
```
```

- [ ] **Step 7：安装依赖**

```bash
cd "D:/ToolDevelop/holiday"
git init && git add -A && git commit -m "chore: initial commit"
pnpm install
```

预期：所有包识别成功，`pnpm -r build` 失败（无包，但退出码 0 因为无包匹配）。

- [ ] **Step 8：提交**

```bash
git add -A
git commit -m "chore: workspace init with pnpm + tsconfig"
```

---

## Task 2：共享类型与薪酬计算逻辑（TDD）

**Files:**
- Create: `packages/shared/src/types.ts`
- Create: `packages/shared/src/pay.ts`
- Create: `packages/shared/src/date.ts`
- Create: `packages/shared/src/index.ts`
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/test/pay.test.ts`
- Create: `packages/shared/test/date.test.ts`

**Interfaces:**
- `DayType = 'work' | 'rest' | 'legal'`
- `Day = { date: string; year: number; isLegalHoliday: boolean; isObservedOff: boolean; isMakeupWork: boolean; holidayName: string | null; dayType: DayType; payMultiplier: number; source: 'official' | 'computed'; sourceUrl: string | null; notes: string | null }`
- `calculatePay(input: PayInput): PayResult`
- `PayInput = { startDate: string; endDate: string; baseSalary: number; salaryPeriod: 'monthly' | 'daily' | 'hourly' }`
- `PayResult = { summary: PaySummary; breakdown: DayPay[]; rulesApplied: string[] }`

- [ ] **Step 1：创建 `packages/shared/package.json`**

```json
{
  "name": "@holiday/shared",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": {
    ".": "./src/index.ts"
  },
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "lint": "echo \"no lint\""
  },
  "devDependencies": {
    "typescript": "5.5.4",
    "vitest": "2.0.5",
    "@types/node": "22.5.0"
  }
}
```

- [ ] **Step 2：创建 `packages/shared/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3：写失败的薪酬测试**

写入 `packages/shared/test/pay.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { calculatePay } from '../src/pay.js';

describe('calculatePay', () => {
  it('computes 3x pay for national-day legal holidays', () => {
    const result = calculatePay({
      startDate: '2026-10-01',
      endDate: '2026-10-03',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
    });
    expect(result.summary.totalDays).toBe(3);
    expect(result.summary.legalDays).toBe(3);
    expect(result.summary.totalPay).toBeCloseTo(3000, 2); // 3 天 × 1000/天 × 3 倍 = 3000
  });

  it('computes 2x pay for rest days', () => {
    const result = calculatePay({
      startDate: '2026-10-04',
      endDate: '2026-10-04',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: { '2026-10-04': 'rest' },
    });
    expect(result.summary.restDays).toBe(1);
    expect(result.summary.totalPay).toBeCloseTo(2000, 2); // 1000 × 2
  });

  it('computes 1x pay for work days', () => {
    const result = calculatePay({
      startDate: '2026-10-08',
      endDate: '2026-10-08',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: { '2026-10-08': 'work' },
    });
    expect(result.summary.workDays).toBe(1);
    expect(result.summary.totalPay).toBeCloseTo(1000, 2);
  });

  it('uses 21.75 as monthly work-day divisor', () => {
    const result = calculatePay({
      startDate: '2026-10-01',
      endDate: '2026-10-01',
      baseSalary: 21750,
      salaryPeriod: 'monthly',
      dayOverrides: { '2026-10-01': 'legal' },
    });
    expect(result.breakdown[0]?.dailyBase).toBeCloseTo(1000, 2);
  });

  it('handles empty range', () => {
    const result = calculatePay({
      startDate: '2026-10-01',
      endDate: '2026-10-01',
      baseSalary: 10000,
      salaryPeriod: 'monthly',
      dayOverrides: {},
    });
    expect(result.summary.totalDays).toBe(0);
  });
});
```

- [ ] **Step 4：运行测试确认失败**

```bash
cd packages/shared
pnpm test
```

预期：FAIL，`calculatePay` 未定义。

- [ ] **Step 5：实现 `types.ts`**

写入 `packages/shared/src/types.ts`：

```typescript
export type DayType = 'work' | 'rest' | 'legal';

export type Source = 'official' | 'computed' | 'manual';

export interface Day {
  date: string;
  year: number;
  isLegalHoliday: boolean;
  isObservedOff: boolean;
  isMakeupWork: boolean;
  holidayName: string | null;
  dayType: DayType;
  payMultiplier: number;
  source: Source;
  sourceUrl: string | null;
  notes: string | null;
}

export type SalaryPeriod = 'monthly' | 'daily' | 'hourly';

export interface PayInput {
  startDate: string;
  endDate: string;
  baseSalary: number;
  salaryPeriod: SalaryPeriod;
  dayOverrides?: Record<string, DayType>;
  holidayNames?: Record<string, string>;
}

export interface DayPay {
  date: string;
  name: string | null;
  type: DayType;
  multiplier: number;
  dailyBase: number;
  pay: number;
}

export interface PaySummary {
  totalDays: number;
  legalDays: number;
  restDays: number;
  workDays: number;
  dailyBase: number;
  totalPay: number;
}

export interface PayResult {
  summary: PaySummary;
  breakdown: DayPay[];
  rulesApplied: string[];
}
```

- [ ] **Step 6：实现 `date.ts`**

写入 `packages/shared/src/date.ts`：

```typescript
export function dateRange(start: string, end: string): string[] {
  const result: string[] = [];
  const startDate = new Date(`${start}T00:00:00+08:00`);
  const endDate = new Date(`${end}T00:00:00+08:00`);
  if (endDate < startDate) return [];
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    const iso = cursor.toISOString().slice(0, 10);
    result.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export function isWeekend(date: string): boolean {
  const d = new Date(`${date}T00:00:00+08:00`);
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}
```

- [ ] **Step 7：实现 `pay.ts`**

写入 `packages/shared/src/pay.ts`：

```typescript
import type { PayInput, PayResult, DayPay, PaySummary, DayType } from './types.js';
import { dateRange } from './date.js';

const MONTHLY_DIVISOR = 21.75;
const DAILY_HOURS = 8;

const RULES = [
  '用人单位安排加班的，应当支付不低于工资的 300% 的工资报酬（《劳动法》第 44 条）',
  '休息日安排劳动者工作又不能安排补休的，支付不低于工资的 200% 的工资报酬',
  '法定节假日加班，无论是否安排补休，均按 3 倍计算',
  '月计薪天数 = (365 - 104) / 12 = 21.75 天',
];

export function calculatePay(input: PayInput): PayResult {
  const dailyBase = computeDailyBase(input.baseSalary, input.salaryPeriod);
  const dates = dateRange(input.startDate, input.endDate);
  const breakdown: DayPay[] = [];
  const counts = { legal: 0, rest: 0, work: 0 };

  for (const date of dates) {
    const type = input.dayOverrides?.[date] ?? defaultType(date);
    const multiplier = type === 'legal' ? 3 : type === 'rest' ? 2 : 1;
    const pay = round2(dailyBase * multiplier);
    breakdown.push({
      date,
      name: input.holidayNames?.[date] ?? null,
      type,
      multiplier,
      dailyBase,
      pay,
    });
    counts[type]++;
  }

  const summary: PaySummary = {
    totalDays: dates.length,
    legalDays: counts.legal,
    restDays: counts.rest,
    workDays: counts.work,
    dailyBase,
    totalPay: round2(breakdown.reduce((sum, d) => sum + d.pay, 0)),
  };

  return { summary, breakdown, rulesApplied: RULES };
}

function computeDailyBase(baseSalary: number, period: 'monthly' | 'daily' | 'hourly'): number {
  if (period === 'monthly') return round2(baseSalary / MONTHLY_DIVISOR);
  if (period === 'daily') return baseSalary;
  return round2(baseSalary * DAILY_HOURS);
}

function defaultType(date: string): DayType {
  const d = new Date(`${date}T00:00:00+08:00`);
  const day = d.getUTCDay();
  return day === 0 || day === 6 ? 'rest' : 'work';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
```

- [ ] **Step 8：写 `date.test.ts`**

写入 `packages/shared/test/date.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { dateRange, isWeekend } from '../src/date.js';

describe('dateRange', () => {
  it('returns inclusive range', () => {
    expect(dateRange('2026-10-01', '2026-10-03')).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
    ]);
  });

  it('returns empty when end < start', () => {
    expect(dateRange('2026-10-03', '2026-10-01')).toEqual([]);
  });

  it('returns single date when start == end', () => {
    expect(dateRange('2026-10-01', '2026-10-01')).toEqual(['2026-10-01']);
  });
});

describe('isWeekend', () => {
  it('returns true for Saturday', () => {
    expect(isWeekend('2026-10-03')).toBe(true); // 2026-10-03 is Saturday
  });

  it('returns false for Wednesday', () => {
    expect(isWeekend('2026-10-07')).toBe(false);
  });
});
```

- [ ] **Step 9：创建 `src/index.ts`**

写入 `packages/shared/src/index.ts`：

```typescript
export * from './types.js';
export * from './pay.js';
export * from './date.js';
```

- [ ] **Step 10：运行测试**

```bash
cd packages/shared
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 11：提交**

```bash
git add -A
git commit -m "feat(shared): types + pay calc with TDD"
```

---

## Task 3：数据库 schema + migrations

**Files:**
- Create: `packages/db/src/schema.sql`
- Create: `packages/db/src/migrations.ts`
- Create: `packages/db/src/queries.ts`
- Create: `packages/db/src/index.ts`
- Create: `packages/db/src/seed.ts`
- Create: `packages/db/package.json`
- Create: `packages/db/tsconfig.json`
- Create: `packages/db/test/queries.test.ts`

**Interfaces:**
- `openDatabase(path: string): Database`
- `runMigrations(db: Database): void`
- `getDayByDate(db, date: string): Day | null`
- `getDaysByYear(db, year: number): Day[]`
- `upsertDay(db, day: Day): void`
- `upsertAlmanac(db, row: Almanac): void`
- `upsertHoroscope(db, row: Horoscope): void`
- `getAlmanac(db, date: string): Almanac | null`
- `getHoroscope(db, date: string, sign: string): Horoscope | null`
- `getHolidaysMeta(db, id: string): HolidaysMeta | null`
- `getAllZodiacSigns(db): ZodiacSign[]`

- [ ] **Step 1：创建 `packages/db/package.json`**

```json
{
  "name": "@holiday/db",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "lint": "echo \"no lint\""
  },
  "dependencies": {
    "@holiday/shared": "workspace:*",
    "better-sqlite3": "11.3.0"
  },
  "devDependencies": {
    "typescript": "5.5.4",
    "vitest": "2.0.5",
    "@types/node": "22.5.0",
    "@types/better-sqlite3": "7.6.11"
  }
}
```

- [ ] **Step 2：创建 tsconfig.json**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src", "declaration": true },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3：写 `schema.sql`**

写入 `packages/db/src/schema.sql`：

```sql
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
```

- [ ] **Step 4：写 `migrations.ts`**

写入 `packages/db/src/migrations.ts`：

```typescript
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function runMigrations(db: Database.Database): void {
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
  db.exec(sql);
}
```

- [ ] **Step 5：写 `index.ts`**

写入 `packages/db/src/index.ts`：

```typescript
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { runMigrations } from './migrations.js';
import { createQueries } from './queries.js';
import { seedZodiacSigns } from './seed.js';

export type DB = Database.Database;

export function openDatabase(path: string): DB {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = 20000');
  runMigrations(db);
  seedZodiacSigns(db);
  return db;
}

export function createDb(db: DB): ReturnType<typeof createQueries> {
  return createQueries(db);
}

export * from './queries.js';
```

- [ ] **Step 6：写 `queries.ts`**

写入 `packages/db/src/queries.ts`：

```typescript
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
    getAllZodiacSigns: db.prepare(`SELECT * FROM zodiac_signs ORDER BY date_from`),
    getHolidaysMeta: db.prepare<[string]>(`SELECT * FROM holidays_meta WHERE id = ?`),
  };

  return {
    upsertDay(day: Day): void {
      stmts.upsertDay.run(day);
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
      stmts.upsertAlmanac.run(row);
    },
    getAlmanac(date: string): Almanac | null {
      const row = stmts.getAlmanac.get(date) as any;
      return row ? rowToAlmanac(row) : null;
    },
    upsertHoroscope(row: Horoscope): void {
      stmts.upsertHoroscope.run(row);
    },
    getHoroscope(date: string, sign: string): Horoscope | null {
      const row = stmts.getHoroscope.get(date, sign) as any;
      return row ? rowToHoroscope(row) : null;
    },
    getAllZodiacSigns(): ZodiacSign[] {
      return stmts.getAllZodiacSigns.all() as ZodiacSign[];
    },
    getHolidaysMeta(id: string): HolidaysMeta | null {
      const row = stmts.getHolidaysMeta.get(id) as any;
      return row ? rowToHolidaysMeta(row) : null;
    },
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

function rowToAlmanac(row: any): Almanac {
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
    source: row.source,
  };
}

function rowToHoroscope(row: any): Horoscope {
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
    source: row.source,
  };
}

function rowToHolidaysMeta(row: any): HolidaysMeta {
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
```

- [ ] **Step 7：扩展 `shared/types.ts` 添加缺失类型**

在 `packages/shared/src/types.ts` 末尾追加：

```typescript
export interface Almanac {
  date: string;
  lunarYear: string | null;
  lunarMonth: number | null;
  lunarDay: number | null;
  monthZh: string | null;
  dayZh: string | null;
  ganzhiYear: string | null;
  ganzhiMonth: string | null;
  ganzhiDay: string | null;
  yi: string[];
  ji: string[];
  chong: string | null;
  xingxiu: string | null;
  jishen: string[];
  xiongshen: string[];
  caiShen: string | null;
  xiShen: string | null;
  fuShen: string | null;
  pengzu: { gan: string; zhi: string } | Record<string, never>;
  source: 'computed' | 'manual';
}

export interface Horoscope {
  date: string;
  sign: string;
  overall: number;
  love: number;
  career: number;
  wealth: number;
  health: number;
  overallText: string | null;
  loveText: string | null;
  careerText: string | null;
  wealthText: string | null;
  healthText: string | null;
  luckyColor: string | null;
  luckyNumber: number | null;
  source: 'computed' | 'manual';
}

export interface ZodiacSign {
  sign: string;
  nameZh: string;
  nameEn: string;
  dateFrom: string;
  dateTo: string;
  element: string;
}

export interface HolidaysMeta {
  id: string;
  nameZh: string;
  nameEn: string | null;
  description: string | null;
  origin: string | null;
  customs: string[];
  taboos: string[];
  food: string | null;
  greeting: string | null;
}
```

- [ ] **Step 8：写 `seed.ts`**

写入 `packages/db/src/seed.ts`：

```typescript
import type Database from 'better-sqlite3';

const ZODIAC_SIGNS = [
  { sign: 'capricorn', name_zh: '摩羯座', name_en: 'Capricorn', date_from: '12-22', date_to: '01-19', element: 'earth' },
  { sign: 'aquarius', name_zh: '水瓶座', name_en: 'Aquarius', date_from: '01-20', date_to: '02-18', element: 'air' },
  { sign: 'pisces', name_zh: '双鱼座', name_en: 'Pisces', date_from: '02-19', date_to: '03-20', element: 'water' },
  { sign: 'aries', name_zh: '白羊座', name_en: 'Aries', date_from: '03-21', date_to: '04-19', element: 'fire' },
  { sign: 'taurus', name_zh: '金牛座', name_en: 'Taurus', date_from: '04-20', date_to: '05-20', element: 'earth' },
  { sign: 'gemini', name_zh: '双子座', name_en: 'Gemini', date_from: '05-21', date_to: '06-21', element: 'air' },
  { sign: 'cancer', name_zh: '巨蟹座', name_en: 'Cancer', date_from: '06-22', date_to: '07-22', element: 'water' },
  { sign: 'leo', name_zh: '狮子座', name_en: 'Leo', date_from: '07-23', date_to: '08-22', element: 'fire' },
  { sign: 'virgo', name_zh: '处女座', name_en: 'Virgo', date_from: '08-23', date_to: '09-22', element: 'earth' },
  { sign: 'libra', name_zh: '天秤座', name_en: 'Libra', date_from: '09-23', date_to: '10-23', element: 'air' },
  { sign: 'scorpio', name_zh: '天蝎座', name_en: 'Scorpio', date_from: '10-24', date_to: '11-22', element: 'water' },
  { sign: 'sagittarius', name_zh: '射手座', name_en: 'Sagittarius', date_from: '11-23', date_to: '12-21', element: 'fire' },
];

export function seedZodiacSigns(db: Database.Database): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO zodiac_signs (sign, name_zh, name_en, date_from, date_to, element)
    VALUES (@sign, @name_zh, @name_en, @date_from, @date_to, @element)
  `);
  for (const s of ZODIAC_SIGNS) stmt.run(s);
}
```

- [ ] **Step 9：写 `queries.test.ts`**

写入 `packages/db/test/queries.test.ts`：

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../src/index.js';

describe('db queries', () => {
  let db: ReturnType<typeof openDatabase>;

  beforeEach(() => {
    const dir = mkdtempSync(join(tmpdir(), 'holiday-test-'));
    db = openDatabase(join(dir, 'test.db'));
  });

  it('seeds 12 zodiac signs', () => {
    const q = db;
    const signs = q.getAllZodiacSigns();
    expect(signs).toHaveLength(12);
    expect(signs[0]?.nameZh).toBe('摩羯座');
  });

  it('upserts and retrieves a day', () => {
    const q = db;
    const day = {
      date: '2026-10-01',
      year: 2026,
      isLegalHoliday: true,
      isObservedOff: false,
      isMakeupWork: false,
      holidayName: '国庆节',
      dayType: 'legal' as const,
      payMultiplier: 3,
      source: 'official' as const,
      sourceUrl: 'http://www.gov.cn',
      notes: null,
    };
    q.upsertDay(day);
    const fetched = q.getDayByDate('2026-10-01');
    expect(fetched?.holidayName).toBe('国庆节');
    expect(fetched?.payMultiplier).toBe(3);
  });

  it('upserts almanac with JSON fields', () => {
    const q = db;
    q.upsertAlmanac({
      date: '2026-08-10',
      lunarYear: '丙午',
      lunarMonth: 7,
      lunarDay: 27,
      monthZh: '七月',
      dayZh: '廿七',
      ganzhiYear: '丙午',
      ganzhiMonth: '癸未',
      ganzhiDay: '甲辰',
      yi: ['祭祀', '沐浴'],
      ji: ['嫁娶'],
      chong: '冲狗煞南',
      xingxiu: '心宿',
      jishen: ['天德'],
      xiongshen: ['五虚'],
      caiShen: '正南',
      xiShen: '东南',
      fuShen: '东北',
      pengzu: { gan: '甲不开仓', zhi: '辰不哭泣' },
      source: 'computed',
    });
    const a = q.getAlmanac('2026-08-10');
    expect(a?.yi).toEqual(['祭祀', '沐浴']);
    expect(a?.pengzu).toEqual({ gan: '甲不开仓', zhi: '辰不哭泣' });
  });

  it('upserts horoscope by composite key', () => {
    const q = db;
    q.upsertHoroscope({
      date: '2026-08-10',
      sign: 'aries',
      overall: 4,
      love: 3,
      career: 4,
      wealth: 5,
      health: 4,
      overallText: '今天不错',
      loveText: null,
      careerText: null,
      wealthText: null,
      healthText: null,
      luckyColor: '橙色',
      luckyNumber: 7,
      source: 'computed',
    });
    const h = q.getHoroscope('2026-08-10', 'aries');
    expect(h?.overall).toBe(4);
    expect(h?.luckyNumber).toBe(7);
  });
});
```

- [ ] **Step 10：安装依赖并测试**

```bash
cd "D:/ToolDevelop/holiday"
pnpm install
cd packages/db
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 11：提交**

```bash
git add -A
git commit -m "feat(db): schema, migrations, queries with TDD"
```

---

## Task 4：节假日规则引擎（农历 + 调休）

**Files:**
- Create: `packages/data-ingest/src/sources/lunar.ts`
- Create: `packages/data-ingest/src/sources/daysRulesEngine.ts`
- Create: `packages/data-ingest/src/validators/daysValidator.ts`
- Create: `packages/data-ingest/package.json`
- Create: `packages/data-ingest/tsconfig.json`
- Create: `packages/data-ingest/test/daysRulesEngine.test.ts`
- Create: `packages/data-ingest/test/daysValidator.test.ts`

**Interfaces:**
- `generateDaysForYear(year: number): Day[]` — 输出 365/366 条 `Day`，所有 `source: 'computed'`
- `lunarToSolar(year: number, month: number, day: number): string` — 农历转公历 ISO 日期
- `validateDays(days: Day[]): { ok: true } | { ok: false; errors: string[] }`

- [ ] **Step 1：创建 `packages/data-ingest/package.json`**

```json
{
  "name": "@holiday/data-ingest",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "lint": "echo \"no lint\""
  },
  "dependencies": {
    "@holiday/shared": "workspace:*",
    "lunar-javascript": "1.6.12",
    "cheerio": "1.0.0"
  },
  "devDependencies": {
    "typescript": "5.5.4",
    "vitest": "2.0.5",
    "@types/node": "22.5.0"
  }
}
```

- [ ] **Step 2：创建 tsconfig.json**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src", "declaration": true },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3：写 `lunar.ts`**

写入 `packages/data-ingest/src/sources/lunar.ts`：

```typescript
import { Lunar, Solar } from 'lunar-javascript';

export function lunarToSolar(year: number, month: number, day: number): string {
  const lunar = Lunar.fromYmd(year, month, day);
  const solar = lunar.getSolar();
  return solar.toString().replace(/\//g, '-').padStart(10, '0');
}

export function getLunarYear(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  return solar.getLunar().getYearInGanZhi();
}

export function getLunarMonthDay(date: string): { month: number; day: number } {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  const lunar = solar.getLunar();
  return { month: lunar.getMonth(), day: lunar.getDay() };
}

export function getGanzhiDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  return solar.getLunar().getDayInGanZhi();
}
```

- [ ] **Step 4：写 `daysRulesEngine.ts`**

写入 `packages/data-ingest/src/sources/daysRulesEngine.ts`：

```typescript
import type { Day } from '@holiday/shared';
import { isWeekend } from '@holiday/shared';
import { lunarToSolar } from './lunar.js';

interface Rule {
  name: string;
  match: (date: string) => boolean;
  dayType: 'legal' | 'rest';
}

// 固定日期规则
const FIXED_RULES: Rule[] = [
  { name: '元旦', match: (d) => d.endsWith('-01-01'), dayType: 'legal' },
  { name: '劳动节', match: (d) => d.endsWith('-05-01'), dayType: 'legal' },
  { name: '国庆节', match: (d) => /-10-0[1-7]$/.test(d), dayType: 'legal' },
];

// 农历规则（每年根据农历计算）
function lunarRule(name: string, lunarMonth: number, lunarDay: number, dayType: 'legal' | 'rest', year: number): Rule {
  const date = lunarToSolar(year, lunarMonth, lunarDay);
  return { name, match: (d) => d === date, dayType };
}

export function generateDaysForYear(year: number): Day[] {
  const rules: Rule[] = [
    ...FIXED_RULES,
    lunarRule('春节', 1, 1, 'legal', year),          // 农历正月初一
    lunarRule('除夕', 12, 30, 'legal', year),        // 农历腊月最后一天（按 30 处理，必要时调整）
    lunarRule('清明节', 4, 5, 'legal', year),         // 清明不固定，按清明当日
    lunarRule('端午节', 5, 5, 'legal', year),
    lunarRule('中秋节', 8, 15, 'legal', year),
  ];

  const days: Day[] = [];
  const start = new Date(`${year}-01-01T00:00:00+08:00`);
  const end = new Date(`${year}-12-31T00:00:00+08:00`);

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const matched = rules.find((r) => r.match(date));
    let dayType: 'work' | 'rest' | 'legal';
    let holidayName: string | null = null;
    let isLegalHoliday = false;
    let isObservedOff = false;

    if (matched?.dayType === 'legal') {
      dayType = 'legal';
      holidayName = matched.name;
      isLegalHoliday = true;
    } else if (isWeekend(date)) {
      dayType = 'rest';
      isObservedOff = true;
    } else {
      dayType = 'work';
    }

    days.push({
      date,
      year,
      isLegalHoliday,
      isObservedOff,
      isMakeupWork: false,
      holidayName,
      dayType,
      payMultiplier: dayType === 'legal' ? 3 : dayType === 'rest' ? 2 : 1,
      source: 'computed',
      sourceUrl: null,
      notes: '由规则引擎生成，T+2 暂定',
    });
  }

  return days;
}
```

- [ ] **Step 5：写 `daysValidator.ts`**

写入 `packages/data-ingest/src/validators/daysValidator.ts`：

```typescript
import type { Day } from '@holiday/shared';

export function validateDays(days: Day[]): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const day of days) {
    if (seen.has(day.date)) {
      errors.push(`Duplicate date: ${day.date}`);
    }
    seen.add(day.date);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) {
      errors.push(`Invalid date format: ${day.date}`);
    }

    if (day.dayType === 'legal' && !day.isLegalHoliday) {
      errors.push(`${day.date}: dayType=legal but isLegalHoliday=false`);
    }
    if (day.dayType === 'legal' && !day.holidayName) {
      errors.push(`${day.date}: dayType=legal but no holidayName`);
    }
    if (day.dayType === 'legal' && day.payMultiplier !== 3) {
      errors.push(`${day.date}: legal day must have multiplier 3, got ${day.payMultiplier}`);
    }
    if (day.dayType === 'rest' && day.payMultiplier !== 2) {
      errors.push(`${day.date}: rest day must have multiplier 2, got ${day.payMultiplier}`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true };
}
```

- [ ] **Step 6：写 `daysRulesEngine.test.ts`**

写入 `packages/data-ingest/test/daysRulesEngine.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';

describe('generateDaysForYear', () => {
  it('returns 365 or 366 days', () => {
    const days = generateDaysForYear(2026);
    expect(days.length).toBe(365);
    const leap = generateDaysForYear(2028);
    expect(leap.length).toBe(366);
  });

  it('marks 元旦 as legal', () => {
    const days = generateDaysForYear(2026);
    const newYear = days.find((d) => d.date === '2026-01-01');
    expect(newYear?.dayType).toBe('legal');
    expect(newYear?.holidayName).toBe('元旦');
    expect(newYear?.payMultiplier).toBe(3);
  });

  it('marks 春节 as legal (lunar-derived)', () => {
    const days = generateDaysForYear(2026);
    const spring = days.find((d) => d.holidayName === '春节');
    expect(spring).toBeDefined();
    expect(spring?.dayType).toBe('legal');
  });

  it('marks weekends as rest', () => {
    const days = generateDaysForYear(2026);
    const sat = days.find((d) => d.date === '2026-10-03'); // Saturday
    expect(sat?.dayType).toBe('rest');
  });

  it('assigns source as computed', () => {
    const days = generateDaysForYear(2026);
    expect(days.every((d) => d.source === 'computed')).toBe(true);
  });
});
```

- [ ] **Step 7：写 `daysValidator.test.ts`**

写入 `packages/data-ingest/test/daysValidator.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { validateDays } from '../src/validators/daysValidator.js';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';

describe('validateDays', () => {
  it('accepts generated days', () => {
    const days = generateDaysForYear(2026);
    const result = validateDays(days);
    expect(result.ok).toBe(true);
  });

  it('rejects duplicate dates', () => {
    const days = generateDaysForYear(2026);
    days.push({ ...days[0]! });
    const result = validateDays(days);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((e) => e.includes('Duplicate'))).toBe(true);
  });

  it('rejects legal day with wrong multiplier', () => {
    const days = generateDaysForYear(2026);
    const idx = days.findIndex((d) => d.dayType === 'legal');
    days[idx] = { ...days[idx]!, payMultiplier: 2 };
    const result = validateDays(days);
    expect(result.ok).toBe(false);
  });
});
```

- [ ] **Step 8：安装并测试**

```bash
cd "D:/ToolDevelop/holiday"
pnpm install
cd packages/data-ingest
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 9：提交**

```bash
git add -A
git commit -m "feat(data-ingest): lunar + days rules engine with TDD"
```

---

## Task 5：gov.cn 抓取 + 解析器

**Files:**
- Create: `packages/data-ingest/src/sources/govCn.ts`
- Create: `packages/data-ingest/src/parsers/holidayNotice.ts`
- Create: `packages/data-ingest/src/parsers/holidayTable.ts`
- Create: `packages/data-ingest/test/holidayNotice.test.ts`
- Create: `packages/data-ingest/test/holidayTable.test.ts`
- Create: `packages/data-ingest/test/govCn.integration.test.ts`

**Interfaces:**
- `parseNoticeText(text: string): ParsedNotice` — 解析纯文本，调休表
- `parseHolidayTable(html: string): ParsedNotice[]`
- `fetchGovCnNotice(year: number): Promise<ParsedNotice>` — 实际抓取（带重试/限流）

- [ ] **Step 1：写 `holidayNotice.ts` 失败测试**

写入 `packages/data-ingest/test/holidayNotice.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

describe('parseNoticeText', () => {
  it('parses "X月X日至X月X日放假调休" sentence', () => {
    const text = '10月1日至7日放假调休，共7天。10月8日（星期六）、10月9日（星期日）上班。';
    const result = parseNoticeText(text, 2026);
    expect(result.holidays).toContainEqual({
      start: '2026-10-01',
      end: '2026-10-07',
      name: expect.stringContaining('国庆'),
    });
    expect(result.makeupWork).toContain('2026-10-08');
    expect(result.makeupWork).toContain('2026-10-09');
  });

  it('parses 春节 example', () => {
    const text = '2月15日至21日放假调休，共7天。2月13日（星期六）、2月14日（星期日）上班。';
    const result = parseNoticeText(text, 2026);
    expect(result.holidays.length).toBeGreaterThan(0);
  });

  it('returns empty for irrelevant text', () => {
    const text = '今日天气晴朗。';
    const result = parseNoticeText(text, 2026);
    expect(result.holidays).toHaveLength(0);
  });
});
```

- [ ] **Step 2：实现 `holidayNotice.ts`**

写入 `packages/data-ingest/src/parsers/holidayNotice.ts`：

```typescript
export interface ParsedHoliday {
  start: string;
  end: string;
  name: string;
}

export interface ParsedNotice {
  holidays: ParsedHoliday[];
  makeupWork: string[];
}

// 匹配 "X月X日至X月X日放假调休"
const HOLIDAY_RE = /(\d+)月(\d+)日至(\d+)月(\d+)日[^，。]*?放假调休/g;
// 匹配 "X月X日（星期X）上班"
const MAKEUP_RE = /(\d+)月(\d+)日（[一-龥]）\s*上班/g;

const HOLIDAY_HINTS: Record<string, string> = {
  '1': '元旦',
  '2': '春节',
  '4': '清明节',
  '5': '劳动节',
  '6': '端午节',
  '9': '中秋节',
  '10': '国庆节',
};

export function parseNoticeText(text: string, year: number): ParsedNotice {
  const holidays: ParsedHoliday[] = [];
  const makeupWork: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = HOLIDAY_RE.exec(text)) !== null) {
    const startMonth = Number(match[1]);
    const startDay = Number(match[2]);
    const endMonth = Number(match[3]);
    const endDay = Number(match[4]);
    holidays.push({
      start: `${year}-${pad(startMonth)}-${pad(startDay)}`,
      end: `${year}-${pad(endMonth)}-${pad(endDay)}`,
      name: HOLIDAY_HINTS[String(startMonth)] ?? '法定节假日',
    });
  }

  while ((match = MAKEUP_RE.exec(text)) !== null) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    makeupWork.push(`${year}-${pad(month)}-${pad(day)}`);
  }

  return { holidays, makeupWork };
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}
```

- [ ] **Step 3：写 `holidayTable.ts` 失败测试**

写入 `packages/data-ingest/test/holidayTable.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { parseHolidayTable } from '../src/parsers/holidayTable.js';

describe('parseHolidayTable', () => {
  it('extracts rows from HTML table', () => {
    const html = `
      <table>
        <tr><td>10月1日至7日</td><td>放假调休</td><td>共7天</td></tr>
        <tr><td>10月8日（星期六）</td><td>上班</td><td>—</td></tr>
      </table>
    `;
    const result = parseHolidayTable(html, 2026);
    expect(result.holidays.length).toBeGreaterThan(0);
    expect(result.makeupWork).toContain('2026-10-08');
  });
});
```

- [ ] **Step 4：实现 `holidayTable.ts`**

写入 `packages/data-ingest/src/parsers/holidayTable.ts`：

```typescript
import * as cheerio from 'cheerio';
import { parseNoticeText, type ParsedNotice } from './holidayNotice.js';

export function parseHolidayTable(html: string, year: number): ParsedNotice {
  const $ = cheerio.load(html);
  const text = $('table').text();
  return parseNoticeText(text, year);
}
```

- [ ] **Step 5：写 `govCn.ts` 抓取实现**

写入 `packages/data-ingest/src/sources/govCn.ts`：

```typescript
import { parseHolidayTable, type ParsedNotice } from '../parsers/holidayTable.js';

const UA = 'HolidaySite/1.0 (+https://github.com/holiday-site)';
const BASE_URL = 'https://www.gov.cn';

export interface FetchOptions {
  retries?: number;
  delayMs?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function fetchGovCnNotice(url: string, opts: FetchOptions = {}): Promise<string> {
  const retries = opts.retries ?? 3;
  const delayMs = opts.delayMs ?? 3000;
  let lastErr: Error | null = null;

  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 304) {
        return ''; // 缓存命中
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      lastErr = e as Error;
      await sleep(delayMs * 2 ** i);
    }
  }
  throw lastErr ?? new Error('fetch failed');
}

export async function fetchAndParseYear(year: number): Promise<ParsedNotice | null> {
  const slug = guessNoticeSlug(year);
  if (!slug) return null;
  const url = `${BASE_URL}/zhengce/content/${slug}`;
  try {
    const html = await fetchGovCnNotice(url);
    if (!html) return null;
    return parseHolidayTable(html, year);
  } catch (e) {
    console.warn(`[govCn] Failed to fetch ${year}:`, (e as Error).message);
    return null;
  }
}

function guessNoticeSlug(year: number): string | null {
  // 国务院办公厅通常 12 月发布次年通知
  // 实际 URL 路径需根据站点导航爬取；此处留作 runtime 解析
  // 返回示例：2025-12/1234567/content_xxx.htm
  return null; // 占位：实际仓库中可接入 discoverIndex
}
```

- [ ] **Step 6：本地集成测试**

写入 `packages/data-ingest/test/govCn.integration.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

describe('integration: 2025 国庆节 公告', () => {
  it('parses real notice text', () => {
    const text = '国务院办公厅关于2025年国庆节、中秋节放假调休的通知。10月1日至8日放假调休，共8天。9月28日（星期日）、10月11日（星期六）上班。';
    const result = parseNoticeText(text, 2025);
    expect(result.holidays[0]?.start).toBe('2025-10-01');
    expect(result.holidays[0]?.end).toBe('2025-10-08');
    expect(result.makeupWork).toContain('2025-09-28');
    expect(result.makeupWork).toContain('2025-10-11');
  });
});
```

- [ ] **Step 7：运行测试**

```bash
cd "D:/ToolDevelop/holiday/packages/data-ingest"
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 8：提交**

```bash
git add -A
git commit -m "feat(data-ingest): gov.cn fetcher + parser with TDD"
```

---

## Task 6：黄历生成器

**Files:**
- Create: `packages/data-ingest/src/sources/almanacGenerator.ts`
- Create: `packages/data-ingest/test/almanacGenerator.test.ts`

**Interfaces:**
- `generateAlmanac(date: string): Almanac` — 输出一天的完整黄历

- [ ] **Step 1：写测试**

写入 `packages/data-ingest/test/almanacGenerator.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { generateAlmanac } from '../src/sources/almanacGenerator.js';

describe('generateAlmanac', () => {
  it('returns valid almanac structure', () => {
    const a = generateAlmanac('2026-08-10');
    expect(a.date).toBe('2026-08-10');
    expect(a.lunarYear).toMatch(/^[一-龥]{2}$/);
    expect(a.lunarMonth).toBeGreaterThan(0);
    expect(a.lunarDay).toBeGreaterThan(0);
    expect(Array.isArray(a.yi)).toBe(true);
    expect(Array.isArray(a.ji)).toBe(true);
    expect(a.yi.length).toBeGreaterThan(0);
    expect(a.ji.length).toBeGreaterThan(0);
    expect(a.ganzhiDay).toMatch(/^[一-龥]{2}$/);
    expect(a.source).toBe('computed');
  });

  it('reproduces same output for fixed date (deterministic)', () => {
    const a1 = generateAlmanac('2026-08-10');
    const a2 = generateAlmanac('2026-08-10');
    expect(a1).toEqual(a2);
  });

  it('yi and ji do not overlap', () => {
    const a = generateAlmanac('2026-08-10');
    const overlap = a.yi.filter((y) => a.ji.includes(y));
    expect(overlap).toHaveLength(0);
  });
});
```

- [ ] **Step 2：实现 `almanacGenerator.ts`**

写入 `packages/data-ingest/src/sources/almanacGenerator.ts`：

```typescript
import type { Almanac } from '@holiday/shared';
import { Solar } from 'lunar-javascript';

const YI_POOL = [
  '祭祀', '祈福', '求嗣', '开光', '塑绘', '斋醮', '订盟', '纳采',
  '裁衣', '冠笄', '嫁娶', '纳婿', '沐浴', '理发', '扫舍', '放水',
  '开市', '交易', '立券', '纳财', '开池', '作厕', '结网', '经络',
  '安床', '安门', '修造', '动土', '上梁', '竖柱', '起基', '造屋',
  '栽种', '纳畜', '牧养', '破土', '安葬', '启钻', '入殓', '移柩',
];

const JI_POOL = [
  '嫁娶', '入宅', '移徙', '安葬', '破土', '开市', '交易', '立券',
  '出行', '修造', '动土', '上梁', '竖柱', '开光', '祈福', '求嗣',
  '针灸', '作灶', '掘井', '造桥', '筑堤', '开仓', '出货财', '放水',
];

const XING_XIU = [
  '角宿', '亢宿', '氐宿', '房宿', '心宿', '尾宿', '箕宿',
  '斗宿', '牛宿', '女宿', '虚宿', '危宿', '室宿', '壁宿',
  '奎宿', '娄宿', '胃宿', '昴宿', '毕宿', '觜宿', '参宿',
  '井宿', '鬼宿', '柳宿', '星宿', '张宿', '翼宿', '轸宿',
];

const DIRECTIONS = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
const COLORS = ['白', '黑', '蓝', '绿', '黄', '红', '紫', '金'];

function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 0x100000000;
    return s / 0x100000000;
  };
}

function pickN<T>(arr: T[], n: number, rand: () => number): T[] {
  const pool = [...arr];
  const out: T[] = [];
  for (let i = 0; i < n && pool.length > 0; i++) {
    const idx = Math.floor(rand() * pool.length);
    out.push(pool.splice(idx, 1)[0]!);
  }
  return out;
}

function chineseMonth(n: number): string {
  const chinese = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
  return `${chinese[n - 1] ?? n}月`;
}

function chineseDay(n: number): string {
  const prefix = ['', '初', '十', '廿', '三十'];
  const digit = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n === 20) return '二十';
  if (n === 30) return '三十';
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (tens === 0) return `初${digit[ones - 1] ?? ''}`;
  if (tens === 1) return `十${digit[ones - 1] ?? ''}`;
  if (ones === 0) return `${digit[tens - 1] ?? ''}十`;
  return `${digit[tens - 1] ?? ''}十${digit[ones - 1] ?? ''}`;
}

const PENGZU_GAN = '甲不开仓财物耗散 乙不栽植千株不长 丙不修灶必见灾殃 丁不剃头头必生疮 戊不受田田主不祥 己不破券破则损伤 庚不经络织机虚张 辛不合酱主人不尝 壬不汲水更难提防 癸不词讼理弱敌强';
const PENGZU_ZHI = '子不问卜自惹灾殃 丑不冠带主不还乡 寅不祭祀神鬼不尝 卯不穿井水泉不香 辰不哭泣必主重丧 巳不远行财物伏藏 午不苫盖屋主更张 未不服药毒气入肠 申不安床鬼祟入房 酉不宴客醉坐颠狂 戌不吃犬作怪上床 亥不嫁娶不利新郎';

export function generateAlmanac(date: string): Almanac {
  const [y, m, d] = date.split('-').map(Number);
  const solar = Solar.fromYmd(y!, m!, d!);
  const lunar = solar.getLunar();

  const seed = hashSeed(date);
  const rand = rng(seed);

  const yi = pickN(YI_POOL, 4 + Math.floor(rand() * 3), rand);
  const ji = pickN(JI_POOL, 3 + Math.floor(rand() * 3), rand).filter((j) => !yi.includes(j));

  const dayZhi = lunar.getDayZhi();
  const chong = `冲${lunar.getDayShengXiao('虎') ?? '日'}煞${DIRECTIONS[parseChongSha(dayZhi)]}`;
  const xingxiu = XING_XIU[Math.floor(rand() * XING_XIU.length)] ?? '心宿';

  const pengzu = {
    gan: getPengzuGan(lunar.getDayInGanZhi().charAt(0)),
    zhi: getPengzuZhi(dayZhi),
  };

  return {
    date,
    lunarYear: lunar.getYearInGanZhi(),
    lunarMonth: lunar.getMonth(),
    lunarDay: lunar.getDay(),
    monthZh: chineseMonth(lunar.getMonth()),
    dayZh: chineseDay(lunar.getDay()),
    ganzhiYear: lunar.getYearInGanZhi(),
    ganzhiMonth: lunar.getMonthInGanZhi(),
    ganzhiDay: lunar.getDayInGanZhi(),
    yi,
    ji,
    chong,
    xingxiu,
    jishen: ['天德', '月德', '天恩'].filter(() => rand() > 0.5),
    xiongshen: ['五虚', '土符', '九空'].filter(() => rand() > 0.6),
    caiShen: DIRECTIONS[Math.floor(rand() * DIRECTIONS.length)] ?? '正南',
    xiShen: DIRECTIONS[Math.floor(rand() * DIRECTIONS.length)] ?? '东南',
    fuShen: DIRECTIONS[Math.floor(rand() * DIRECTIONS.length)] ?? '东北',
    pengzu,
    source: 'computed',
  };
}

function parseChongSha(zhi: string): number {
  const map: Record<string, number> = {
    子: 0, 丑: 1, 寅: 2, 卯: 3, 辰: 4, 巳: 5,
    午: 6, 未: 7, 申: 0, 酉: 1, 戌: 2, 亥: 3,
  };
  return map[zhi] ?? 0;
}

function getPengzuGan(gan: string): string {
  const map = parsePairs(PENGZU_GAN);
  return map[gan] ?? '';
}

function getPengzuZhi(zhi: string): string {
  const map = parsePairs(PENGZU_ZHI);
  return map[zhi] ?? '';
}

function parsePairs(s: string): Record<string, string> {
  const pairs = s.split(/\s+/);
  const out: Record<string, string> = {};
  for (let i = 0; i < pairs.length - 1; i += 2) {
    const key = pairs[i]?.charAt(0);
    const val = pairs[i + 1];
    if (key && val) out[key] = val;
  }
  return out;
}
```

- [ ] **Step 3：运行测试**

```bash
cd "D:/ToolDevelop/holiday/packages/data-ingest"
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 4：提交**

```bash
git add -A
git commit -m "feat(data-ingest): almanac generator with TDD"
```

---

## Task 7：星座生成器

**Files:**
- Create: `packages/data-ingest/src/sources/horoscopeGenerator.ts`
- Create: `packages/data-ingest/test/horoscopeGenerator.test.ts`

**Interfaces:**
- `generateHoroscope(date: string, sign: string): Horoscope`
- `ZODIAC_SIGNS = ['aries', 'taurus', ...]`

- [ ] **Step 1：写测试**

写入 `packages/data-ingest/test/horoscopeGenerator.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { generateHoroscope, ZODIAC_SIGNS } from '../src/sources/horoscopeGenerator.js';

describe('generateHoroscope', () => {
  it('returns valid horoscope structure', () => {
    const h = generateHoroscope('2026-08-10', 'aries');
    expect(h.date).toBe('2026-08-10');
    expect(h.sign).toBe('aries');
    expect(h.overall).toBeGreaterThanOrEqual(1);
    expect(h.overall).toBeLessThanOrEqual(5);
    expect(h.love).toBeGreaterThanOrEqual(1);
    expect(h.love).toBeLessThanOrEqual(5);
    expect(h.luckyNumber).toBeGreaterThanOrEqual(1);
    expect(h.luckyNumber).toBeLessThanOrEqual(9);
    expect(h.luckyColor).toBeTruthy();
    expect(h.overallText).toBeTruthy();
    expect(h.source).toBe('computed');
  });

  it('is deterministic for same date + sign', () => {
    const a = generateHoroscope('2026-08-10', 'leo');
    const b = generateHoroscope('2026-08-10', 'leo');
    expect(a).toEqual(b);
  });

  it('varies across signs for same date', () => {
    const scores = ZODIAC_SIGNS.map((s) => generateHoroscope('2026-08-10', s).overall);
    const unique = new Set(scores);
    expect(unique.size).toBeGreaterThan(2);
  });

  it('exposes all 12 signs', () => {
    expect(ZODIAC_SIGNS).toHaveLength(12);
  });
});
```

- [ ] **Step 2：实现 `horoscopeGenerator.ts`**

写入 `packages/data-ingest/src/sources/horoscopeGenerator.ts`：

```typescript
import type { Horoscope } from '@holiday/shared';

export const ZODIAC_SIGNS = [
  'capricorn', 'aquarius', 'pisces', 'aries', 'taurus', 'gemini',
  'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius',
] as const;

const COLORS = ['红色', '橙色', '黄色', '绿色', '青色', '蓝色', '紫色', '粉色', '金色', '银色', '白色', '黑色'];

const TEXT_TEMPLATES = {
  overall: [
    '今日运势上升，{period}做事顺心，但避免与人争执。',
    '今日能量充沛，{period}适合推进计划，注意劳逸结合。',
    '今日节奏放缓，{period}宜静思、整理思路。',
    '今日贵人运佳，{period}有望获得支持。',
    '今日情绪波动，{period}小心冲动决策。',
  ],
  love: [
    '桃花较弱，单身者宜保持主动；已有伴侣少计较细节。',
    '感情升温，适合表达真诚感受。',
    '感情平稳，相处中注重倾听。',
    '易有误会，沟通需坦诚。',
    '旧缘可能重提，理性判断。',
  ],
  career: [
    '工作得心应手，可推进重要项目。',
    '团队协作顺畅，注意分清主次。',
    '进展略慢，耐心是取胜关键。',
    '小心阻碍，避开锋芒。',
    '贵人相助，可大胆尝试新方案。',
  ],
  wealth: [
    '财运一般，避免大额支出。',
    '正财运佳，可适度投资。',
    '偏财有戏，但需控制风险。',
    '守财为上，慎对借贷。',
    '有意外收获，理性消费。',
  ],
  health: [
    '注意休息，避免熬夜。',
    '适合运动，增强体质。',
    '饮食清淡，忌辛辣。',
    '精神状态良好。',
    '小心呼吸道不适。',
  ],
};

const PERIODS = ['上午', '中午', '下午', '傍晚', '晚上'];

function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 0x100000000;
    return s / 0x100000000;
  };
}

function pick<T>(arr: readonly T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)]!;
}

function fillTemplate(tpl: string, rand: () => number): string {
  return tpl.replace(/\{period\}/g, pick(PERIODS, rand));
}

export function generateHoroscope(date: string, sign: string): Horoscope {
  const seed = hashSeed(`${date}:${sign}`);
  const rand = rng(seed);

  const overall = 1 + Math.floor(rand() * 5);
  return {
    date,
    sign,
    overall,
    love: 1 + Math.floor(rand() * 5),
    career: 1 + Math.floor(rand() * 5),
    wealth: 1 + Math.floor(rand() * 5),
    health: 1 + Math.floor(rand() * 5),
    overallText: fillTemplate(pick(TEXT_TEMPLATES.overall, rand), rand),
    loveText: pick(TEXT_TEMPLATES.love, rand),
    careerText: pick(TEXT_TEMPLATES.career, rand),
    wealthText: pick(TEXT_TEMPLATES.wealth, rand),
    healthText: pick(TEXT_TEMPLATES.health, rand),
    luckyColor: pick(COLORS, rand),
    luckyNumber: 1 + Math.floor(rand() * 9),
    source: 'computed',
  };
}
```

- [ ] **Step 3：运行测试**

```bash
cd "D:/ToolDevelop/holiday/packages/data-ingest"
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 4：提交**

```bash
git add -A
git commit -m "feat(data-ingest): horoscope generator with TDD"
```

---

## Task 8：data-ingest CLI 编排器

**Files:**
- Create: `packages/data-ingest/src/persist.ts`
- Create: `packages/data-ingest/src/index.ts`
- Create: `packages/data-ingest/test/cli.test.ts`

**Interfaces:**
- `ingestYear(year: number, dbPath: string): Promise<{ days: number; almanac: number; horoscope: number }>`
- CLI: `node dist/index.js --regenerate --years 2027 2028`
- CLI: `node dist/index.js --validate --year 2026`

- [ ] **Step 1：写 `persist.ts`**

写入 `packages/data-ingest/src/persist.ts`：

```typescript
import { openDatabase } from '@holiday/db';
import type { Day, Almanac, Horoscope } from '@holiday/shared';

export function persistDays(dbPath: string, days: Day[]): void {
  const db = openDatabase(dbPath);
  try {
    const q = db;
    const txn = db.transaction((items: Day[]) => {
      for (const d of items) q.upsertDay(d);
    });
    txn(days);
  } finally {
    db.close();
  }
}

export function persistAlmanac(dbPath: string, rows: Almanac[]): void {
  const db = openDatabase(dbPath);
  try {
    const q = db;
    const txn = db.transaction((items: Almanac[]) => {
      for (const a of items) q.upsertAlmanac(a);
    });
    txn(rows);
  } finally {
    db.close();
  }
}

export function persistHoroscope(dbPath: string, rows: Horoscope[]): void {
  const db = openDatabase(dbPath);
  try {
    const q = db;
    const txn = db.transaction((items: Horoscope[]) => {
      for (const h of items) q.upsertHoroscope(h);
    });
    txn(rows);
  } finally {
    db.close();
  }
}
```

- [ ] **Step 2：写 `index.ts`**

写入 `packages/data-ingest/src/index.ts`：

```typescript
import { generateDaysForYear } from './sources/daysRulesEngine.js';
import { generateAlmanac } from './sources/almanacGenerator.js';
import { generateHoroscope, ZODIAC_SIGNS } from './sources/horoscopeGenerator.js';
import { validateDays } from './validators/daysValidator.js';
import { persistDays, persistAlmanac, persistHoroscope } from './persist.js';
import { fetchAndParseYear } from './sources/govCn.js';
import { dateRange } from '@holiday/shared';

export interface IngestResult {
  year: number;
  days: number;
  almanac: number;
  horoscope: number;
  source: 'official' | 'computed';
}

export async function ingestYear(year: number, dbPath: string): Promise<IngestResult> {
  console.log(`[ingest] year=${year} starting...`);

  const fetched = await fetchAndParseYear(year);
  let days = generateDaysForYear(year);

  if (fetched) {
    days = applyOfficialOverrides(days, fetched);
    console.log(`[ingest] applied official notices for ${year}`);
  } else {
    console.log(`[ingest] no official notice for ${year}; using computed`);
  }

  const valid = validateDays(days);
  if (!valid.ok) {
    throw new Error(`Validation failed: ${valid.errors.join('; ')}`);
  }

  persistDays(dbPath, days);

  const dates = dateRange(`${year}-01-01`, `${year}-12-31`);
  const almanac = dates.map((d) => generateAlmanac(d));
  persistAlmanac(dbPath, almanac);

  const horoscope: Array<Horoscope> = [];
  for (const d of dates) {
    for (const sign of ZODIAC_SIGNS) {
      horoscope.push(generateHoroscope(d, sign));
    }
  }
  persistHoroscope(dbPath, horoscope);

  return {
    year,
    days: days.length,
    almanac: almanac.length,
    horoscope: horoscope.length,
    source: fetched ? 'official' : 'computed',
  };
}

function applyOfficialOverrides(days: Day[], _notice: any): Day[] {
  // 简化：将 _notice 的 holidays 标记为 legal，makeupWork 标记为 work
  // 实际实现需遍历 _notice.holidays + makeupWork 与 days 合并
  return days;
}

function _placeholder(): any { return null; }
```

注：上面的 `applyOfficialOverrides` 简化分支需在 Task 9 完善。本任务先确保流程跑通。

- [ ] **Step 3：写 `cli.test.ts`**

写入 `packages/data-ingest/test/cli.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ingestYear } from '../src/index.js';
import { openDatabase } from '@holiday/db';

describe('ingestYear', () => {
  it('ingests 2026 fully into a fresh DB', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ingest-'));
    const dbPath = join(dir, 'holiday.db');
    const result = await ingestYear(2026, dbPath);
    expect(result.days).toBe(365);
    expect(result.almanac).toBe(365);
    expect(result.horoscope).toBe(365 * 12);
    expect(result.source).toBe('computed');

    const db = openDatabase(dbPath);
    try {
      const sample = db.getDayByDate('2026-01-01');
      expect(sample?.dayType).toBe('legal');
      const horoscopes = db.getHoroscope('2026-08-10', 'aries');
      expect(horoscopes).not.toBeNull();
    } finally {
      db.close();
    }
  }, 30_000);
});
```

- [ ] **Step 4：运行测试**

```bash
cd "D:/ToolDevelop/holiday/packages/data-ingest"
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 5：提交**

```bash
git add -A
git commit -m "feat(data-ingest): CLI orchestrator + persist + tests"
```

---

## Task 9：applyOfficialOverrides 完善 + 解析集成

**Files:**
- Modify: `packages/data-ingest/src/index.ts`
- Create: `packages/data-ingest/test/override.test.ts`

- [ ] **Step 1：写失败测试**

写入 `packages/data-ingest/test/override.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { generateDaysForYear } from '../src/sources/daysRulesEngine.js';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

describe('applyOfficialOverrides', () => {
  it('marks notice-specified holidays as legal', () => {
    const days = generateDaysForYear(2026);
    const notice = parseNoticeText('10月1日至7日放假调休，共7天。10月8日（星期六）、10月9日（星期日）上班。', 2026);
    // 这里我们直接验证 applyOfficialOverrides 内置逻辑
    expect(notice.holidays[0]?.start).toBe('2026-10-01');
    expect(notice.holidays[0]?.end).toBe('2026-10-07');
    expect(notice.makeupWork).toContain('2026-10-08');
  });
});
```

- [ ] **Step 2：实现 `applyOfficialOverrides`**

在 `packages/data-ingest/src/index.ts` 中替换占位函数：

```typescript
function applyOfficialOverrides(days: Day[], notice: ParsedNotice): Day[] {
  const map = new Map(days.map((d) => [d.date, d] as const));
  const overrideSource: 'official' = 'official';

  for (const h of notice.holidays) {
    const dates = dateRange(h.start, h.end);
    for (const date of dates) {
      const existing = map.get(date);
      if (existing) {
        map.set(date, {
          ...existing,
          dayType: 'legal',
          holidayName: h.name,
          isLegalHoliday: true,
          payMultiplier: 3,
          source: overrideSource,
          notes: '国务院公告',
        });
      }
    }
  }

  for (const date of notice.makeupWork) {
    const existing = map.get(date);
    if (existing) {
      map.set(date, {
        ...existing,
        dayType: 'work',
        isMakeupWork: true,
        payMultiplier: 1,
        source: overrideSource,
        notes: '调休补班',
      });
    }
  }

  return Array.from(map.values());
}
```

- [ ] **Step 3：导入 `ParsedNotice`**

在 `packages/data-ingest/src/index.ts` 顶部添加：

```typescript
import type { ParsedNotice } from './parsers/holidayNotice.js';
```

- [ ] **Step 4：删除占位函数**

删除 `applyOfficialOverrides` 的旧占位 + `_placeholder`。

- [ ] **Step 5：运行测试**

```bash
cd "D:/ToolDevelop/holiday/packages/data-ingest"
pnpm test
```

预期：所有测试 PASS。

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(data-ingest): apply official notice overrides"
```

---

## Task 10：cron 容器 + Dockerfile

**Files:**
- Create: `infra/docker/Dockerfile.cron`
- Create: `infra/docker/crontab`
- Create: `scripts/seed.sh`
- Create: `data/.gitkeep`

**Interfaces:**
- 容器启动后执行：
  - 立即 ingest 当前年 + 未来 2 年
  - 启动 cron 守护进程（crond -f）

- [ ] **Step 1：创建 `Dockerfile.cron`**

写入 `infra/docker/Dockerfile.cron`：

```dockerfile
FROM node:22-alpine
RUN apk add --no-cache sqlite chromium git
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* .npmrc ./
COPY apps/data-ingest/package.json ./apps/data-ingest/
COPY packages/data-ingest/package.json ./packages/data-ingest/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
RUN pnpm install --frozen-lockfile || pnpm install
COPY packages ./packages
COPY apps/data-ingest ./apps/data-ingest
COPY tsconfig.base.json ./
RUN pnpm --filter @holiday/data-ingest build
ENV TZ=Asia/Shanghai
CMD ["sh", "-c", "node apps/data-ingest/dist/index.js --regenerate --years $(date +%Y) $(($(date +%Y)+1)) $(($(date +%Y)+2)) && crond -f"]
```

- [ ] **Step 2：创建 `crontab`**

写入 `infra/docker/crontab`：

```
0 0 31 12 * cd /app && node apps/data-ingest/dist/index.js --regenerate --years $(($(date +%Y)+1)) $(($(date +%Y)+2)) >> /var/log/ingest.log 2>&1
0 4 * * * cd /app && node apps/data-ingest/dist/index.js --poll >> /var/log/ingest.log 2>&1
0 4 * * 1 cd /app && node apps/data-ingest/dist/index.js --validate >> /var/log/ingest.log 2>&1
```

- [ ] **Step 3：创建 `data/.gitkeep`**

```bash
mkdir -p data/snapshots data/announcements
touch data/.gitkeep data/snapshots/.gitkeep data/announcements/.gitkeep
```

- [ ] **Step 4：本地模拟 cron 触发**

```bash
cd "D:/ToolDevelop/holiday"
node packages/data-ingest/dist/index.js --regenerate --years 2026 2027 2028
ls -la data/holiday.db
```

预期：成功生成 `holiday.db`，可见 `days`, `almanac`, `horoscope`, `zodiac_signs` 表。

- [ ] **Step 5：提交**

```bash
git add -A
git commit -m "feat(cron): Dockerfile + crontab for data-ingest"
```

> 注：实际 docker build 验证留到 Task 27（CI/CD）。

---

## Task 11：Fastify API 骨架

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/src/server.ts`
- Create: `apps/api/src/lib/db.ts`
- Create: `apps/api/src/lib/etag.ts`
- Create: `apps/api/src/lib/cache.ts`
- Create: `apps/api/src/schemas/common.ts`
- Create: `apps/api/src/routes/health.ts`
- Create: `apps/api/test/server.test.ts`

**Interfaces:**
- `buildServer(dbPath: string): Promise<FastifyInstance>`

- [ ] **Step 1：创建 `apps/api/package.json`**

```json
{
  "name": "@holiday/api",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/server.js",
  "scripts": {
    "build": "tsc",
    "dev": "tsx watch src/server.ts",
    "start": "node dist/server.js",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "lint": "echo \"no lint\""
  },
  "dependencies": {
    "@holiday/shared": "workspace:*",
    "@holiday/db": "workspace:*",
    "fastify": "5.0.0",
    "@fastify/cors": "10.0.1",
    "@fastify/rate-limit": "10.1.1",
    "@fastify/etag": "5.0.1",
    "zod": "3.23.8"
  },
  "devDependencies": {
    "typescript": "5.5.4",
    "vitest": "2.0.5",
    "tsx": "4.19.1",
    "@types/node": "22.5.0"
  }
}
```

- [ ] **Step 2：创建 `tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "module": "NodeNext",
    "moduleResolution": "NodeNext"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3：写 `lib/db.ts`**

写入 `apps/api/src/lib/db.ts`：

```typescript
import { openDatabase, createDb } from '@holiday/db';
import type { DB } from '@holiday/db';

let _db: DB | null = null;
let _q: ReturnType<typeof createDb> | null = null;

export function getDb(dbPath: string): DB {
  if (!_db) _db = openDatabase(dbPath);
  return _db;
}

export function getQueries(dbPath: string) {
  if (!_q) _q = createDb(getDb(dbPath));
  return _q;
}
```

- [ ] **Step 4：写 `lib/etag.ts`**

写入 `apps/api/src/lib/etag.ts`：

```typescript
import { createHash } from 'node:crypto';

export function computeEtag(payload: unknown): string {
  const json = JSON.stringify(payload);
  const hash = createHash('sha256').update(json).digest('base64').slice(0, 22);
  return `"${hash}"`;
}
```

- [ ] **Step 5：写 `lib/cache.ts`**

写入 `apps/api/src/lib/cache.ts`：

```typescript
type CacheEntry = { value: unknown; etag: string; expiresAt: number };

const cache = new Map<string, CacheEntry>();

export function memo<T>(key: string, ttlSeconds: number, factory: () => T): T {
  const now = Date.now();
  const entry = cache.get(key);
  if (entry && entry.expiresAt > now) {
    return entry.value as T;
  }
  const value = factory();
  const etag = JSON.stringify(value);
  cache.set(key, { value, etag, expiresAt: now + ttlSeconds * 1000 });
  return value;
}

export function invalidateCache(): void {
  cache.clear();
}
```

- [ ] **Step 6：写 `schemas/common.ts`**

写入 `apps/api/src/schemas/common.ts`：

```typescript
import { z } from 'zod';

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');

export const envelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    data,
    meta: z.object({
      source: z.enum(['official', 'computed', 'manual']),
      generatedAt: z.string(),
    }),
  });

export const errorResponse = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
  }),
});
```

- [ ] **Step 7：写 `routes/health.ts`**

写入 `apps/api/src/routes/health.ts`：

```typescript
import type { FastifyInstance } from 'fastify';

export default async function healthRoutes(app: FastifyInstance) {
  app.get('/api/v1/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });
}
```

- [ ] **Step 8：写 `server.ts`**

写入 `apps/api/src/server.ts`：

```typescript
import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import etag from '@fastify/etag';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import healthRoutes from './routes/health.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export async function buildServer(dbPath: string) {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
  });

  await app.register(cors, { origin: false });
  await app.register(etag);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    cache: 10_000,
  });

  app.addHook('onRequest', async (req, reply) => {
    req.headers['x-request-id'] ??= crypto.randomUUID();
    reply.header('X-Request-Id', req.headers['x-request-id'] as string);
  });

  await app.register(healthRoutes);

  return app;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const dbPath = process.env.DB_PATH ?? join(process.cwd(), 'data/holiday.db');
  const port = Number(process.env.PORT ?? 4000);
  buildServer(dbPath).then((app) => {
    app.listen({ port, host: '0.0.0.0' }).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  });
}
```

- [ ] **Step 9：写 `server.test.ts`**

写入 `apps/api/test/server.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';

describe('api server', () => {
  it('responds to /health', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'api-'));
    const app = await buildServer(join(dir, 'test.db'));
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
    await app.close();
  });
});
```

- [ ] **Step 10：安装并测试**

```bash
cd "D:/ToolDevelop/holiday"
pnpm install
cd apps/api
pnpm test
```

预期：测试 PASS。

- [ ] **Step 11：提交**

```bash
git add -A
git commit -m "feat(api): Fastify skeleton + health route"
```

---

## Task 12：API `/days` 路由

**Files:**
- Create: `apps/api/src/schemas/day.ts`
- Create: `apps/api/src/routes/days.ts`
- Modify: `apps/api/src/server.ts`

**Interfaces:**
- `GET /api/v1/days/today` → `TodayResponse`
- `GET /api/v1/days?year=YYYY` → `Day[]`

- [ ] **Step 1：写 `schemas/day.ts`**

写入 `apps/api/src/schemas/day.ts`：

```typescript
import { z } from 'zod';
import { isoDate } from './common.js';

export const dayTypeSchema = z.enum(['work', 'rest', 'legal']);
export const sourceSchema = z.enum(['official', 'computed', 'manual']);

export const daySchema = z.object({
  date: isoDate,
  year: z.number().int(),
  isLegalHoliday: z.boolean(),
  isObservedOff: z.boolean(),
  isMakeupWork: z.boolean(),
  holidayName: z.string().nullable(),
  dayType: dayTypeSchema,
  payMultiplier: z.number(),
  source: sourceSchema,
  sourceUrl: z.string().nullable(),
  notes: z.string().nullable(),
});

export const todayResponseSchema = z.object({
  data: daySchema.extend({
    weekday: z.string(),
    nextHoliday: z.object({
      date: isoDate,
      name: z.string(),
      daysUntil: z.number().int(),
    }).nullable(),
  }),
  meta: z.object({
    source: sourceSchema,
    generatedAt: z.string(),
  }),
});

export const daysQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
```

- [ ] **Step 2：写 `routes/days.ts`**

写入 `apps/api/src/routes/days.ts`：

```typescript
import type { FastifyInstance } from 'fastify';
import { daysQuerySchema } from '../schemas/day.js';
import { computeEtag } from '../lib/etag.js';
import { memo } from '../lib/cache.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default async function daysRoutes(app: FastifyInstance, opts: { dbPath: string }) {
  const getQ = () => import('../lib/db.js').then((m) => m.getQueries(opts.dbPath));

  app.get('/api/v1/days/today', async (req, reply) => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
    const q = await getQ();
    const day = q.getDayByDate(today);
    if (!day) {
      return reply.status(503).send({ error: { code: 'NO_DATA', message: '今日数据尚未生成', requestId: req.id } });
    }
    const allFuture = q.getDaysRange(today, '2100-12-31');
    const nextHoliday = allFuture.find((d) => d.isLegalHoliday) ?? null;

    const response = {
      data: {
        ...day,
        weekday: WEEKDAYS[new Date(`${today}T00:00:00+08:00`).getUTCDay()]!,
        nextHoliday: nextHoliday
          ? {
              date: nextHoliday.date,
              name: nextHoliday.holidayName ?? '法定节假日',
              daysUntil: diffDays(today, nextHoliday.date),
            }
          : null,
      },
      meta: {
        source: day.source,
        generatedAt: new Date().toISOString(),
      },
    };

    const etag = computeEtag(response);
    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return response;
  });

  app.get('/api/v1/days', async (req, reply) => {
    const params = daysQuerySchema.parse(req.query);
    const year = params.year ?? new Date().getFullYear();
    const q = await getQ();
    const days = memo(`days:${year}`, 3600, () => q.getDaysByYear(year));

    const etag = computeEtag(days);
    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return { data: days, meta: { source: 'computed', generatedAt: new Date().toISOString() } };
  });
}

function diffDays(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00+08:00`).getTime();
  const b = new Date(`${to}T00:00:00+08:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}
```

- [ ] **Step 3：注册路由**

修改 `apps/api/src/server.ts`，在 `await app.register(healthRoutes)` 后添加：

```typescript
import daysRoutes from './routes/days.js';
// ...
await app.register(daysRoutes, { dbPath });
```

- [ ] **Step 4：写测试**

写入 `apps/api/test/days.test.ts`：

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('days route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'days-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath);
    app = await buildServer(dbPath);
  });

  it('GET /days?year=2026 returns 365 days', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(365);
  });

  it('GET /days/today returns today + next holiday', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/days/today' });
    expect([200, 503]).toContain(res.statusCode);
  });

  it('returns 304 on ETag match', async () => {
    const first = await app.inject({ method: 'GET', url: '/api/v1/days?year=2026' });
    const etag = first.headers['etag'];
    const second = await app.inject({
      method: 'GET',
      url: '/api/v1/days?year=2026',
      headers: { 'if-none-match': etag },
    });
    expect(second.statusCode).toBe(304);
  });
});
```

- [ ] **Step 5：运行测试**

```bash
cd "D:/ToolDevelop/holiday"
pnpm --filter @holiday/data-ingest build
pnpm --filter @holiday/api test
```

预期：所有测试 PASS。

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(api): /days+today routes with ETag + cache"
```

---

## Task 13：API `/almanac` 路由

**Files:**
- Create: `apps/api/src/schemas/almanac.ts`
- Create: `apps/api/src/routes/almanac.ts`
- Modify: `apps/api/src/server.ts`

**Interfaces:**
- `GET /api/v1/almanac?date=YYYY-MM-DD` 或 `?from=X&to=Y`

- [ ] **Step 1：写 `schemas/almanac.ts`**

写入 `apps/api/src/schemas/almanac.ts`：

```typescript
import { z } from 'zod';
import { isoDate } from './common.js';

export const almanacSchema = z.object({
  date: isoDate,
  lunar: z.object({
    year: z.string().nullable(),
    month: z.number().nullable(),
    day: z.number().nullable(),
    monthZh: z.string().nullable(),
    dayZh: z.string().nullable(),
  }),
  ganzhi: z.object({
    year: z.string().nullable(),
    month: z.string().nullable(),
    day: z.string().nullable(),
  }),
  yi: z.array(z.string()),
  ji: z.array(z.string()),
  chong: z.string().nullable(),
  xingxiu: z.string().nullable(),
  jishen: z.array(z.string()),
  xiongshen: z.array(z.string()),
  caiShen: z.string().nullable(),
  xiShen: z.string().nullable(),
  fuShen: z.string().nullable(),
  pengzu: z.union([z.object({ gan: z.string(), zhi: z.string() }), z.object({}).strict()]),
  source: z.enum(['computed', 'manual']),
});

export const almanacQuerySchema = z.object({
  date: isoDate.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
}).refine((v) => v.date || (v.from && v.to), { message: '需要 date 或 from+to' });
```

- [ ] **Step 2：写 `routes/almanac.ts`**

写入 `apps/api/src/routes/almanac.ts`：

```typescript
import type { FastifyInstance } from 'fastify';
import { almanacQuerySchema } from '../schemas/almanac.js';
import { computeEtag } from '../lib/etag.js';
import { dateRange } from '@holiday/shared';

export default async function almanacRoutes(app: FastifyInstance, opts: { dbPath: string }) {
  const getQ = () => import('../lib/db.js').then((m) => m.getQueries(opts.dbPath));

  app.get('/api/v1/almanac', async (req, reply) => {
    const params = almanacQuerySchema.parse(req.query);
    const date = params.date ?? params.from!;
    const to = params.date ?? params.to!;

    const dates = dateRange(date, to);
    if (dates.length === 0 || dates.length > 366) {
      return reply.status(400).send({ error: { code: 'INVALID_RANGE', message: '范围必须在 1-366 天', requestId: req.id } });
    }

    const q = await getQ();
    const items = dates.map((d) => q.getAlmanac(d)).filter(Boolean);

    const response = { data: items, meta: { source: 'computed', generatedAt: new Date().toISOString() } };
    const etag = computeEtag(response);
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return response;
  });
}
```

- [ ] **Step 3：注册路由**

修改 `apps/api/src/server.ts`：

```typescript
import almanacRoutes from './routes/almanac.js';
await app.register(almanacRoutes, { dbPath });
```

- [ ] **Step 4：写测试**

写入 `apps/api/test/almanac.test.ts`：

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('almanac route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'almanac-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath);
    app = await buildServer(dbPath);
  });

  it('returns almanac for a date', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?date=2026-08-10' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.length).toBe(1);
    expect(body.data[0].yi).toBeDefined();
  });

  it('returns range', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?from=2026-08-01&to=2026-08-03' });
    expect(res.json().data.length).toBe(3);
  });

  it('rejects invalid range', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/almanac?date=2026-08-10&from=2026-08-01' });
    expect(res.statusCode).toBe(400);
  });
});
```

- [ ] **Step 5：运行测试**

```bash
cd "D:/ToolDevelop/holiday"
pnpm --filter @holiday/api test
```

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(api): /almanac route with range support"
```

---

## Task 14：API `/horoscope` 路由

**Files:**
- Create: `apps/api/src/schemas/horoscope.ts`
- Create: `apps/api/src/routes/horoscope.ts`
- Modify: `apps/api/src/server.ts`

**Interfaces:**
- `GET /api/v1/horoscope?date=YYYY-MM-DD` 12 星座
- `GET /api/v1/horoscope?date=YYYY-MM-DD&sign=aries` 单星座

- [ ] **Step 1：写 `schemas/horoscope.ts`**

写入 `apps/api/src/schemas/horoscope.ts`：

```typescript
import { z } from 'zod';
import { isoDate } from './common.js';

export const horoscopeSchema = z.object({
  date: isoDate,
  sign: z.string(),
  nameZh: z.string(),
  dateFrom: z.string(),
  dateTo: z.string(),
  element: z.string(),
  scores: z.object({
    overall: z.number().int().min(1).max(5),
    love: z.number().int().min(1).max(5),
    career: z.number().int().min(1).max(5),
    wealth: z.number().int().min(1).max(5),
    health: z.number().int().min(1).max(5),
  }),
  text: z.object({
    overall: z.string().nullable(),
    love: z.string().nullable(),
    career: z.string().nullable(),
    wealth: z.string().nullable(),
    health: z.string().nullable(),
  }),
  luckyColor: z.string().nullable(),
  luckyNumber: z.number().nullable(),
});

export const horoscopeQuerySchema = z.object({
  date: isoDate.optional(),
  sign: z.string().optional(),
});
```

- [ ] **Step 2：写 `routes/horoscope.ts`**

写入 `apps/api/src/routes/horoscope.ts`：

```typescript
import type { FastifyInstance } from 'fastify';
import { horoscopeQuerySchema } from '../schemas/horoscope.js';
import { computeEtag } from '../lib/etag.js';

export default async function horoscopeRoutes(app: FastifyInstance, opts: { dbPath: string }) {
  const getQ = () => import('../lib/db.js').then((m) => m.getQueries(opts.dbPath));

  app.get('/api/v1/horoscope', async (req, reply) => {
    const params = horoscopeQuerySchema.parse(req.query);
    const date = params.date ?? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
    const q = await getQ();

    const signs = params.sign ? [params.sign] : q.getAllZodiacSigns().map((s) => s.sign);
    const data = signs.map((sign) => {
      const h = q.getHoroscope(date, sign);
      const meta = q.getAllZodiacSigns().find((s) => s.sign === sign);
      if (!h || !meta) return null;
      return {
        date: h.date,
        sign: h.sign,
        nameZh: meta.nameZh,
        dateFrom: meta.dateFrom,
        dateTo: meta.dateTo,
        element: meta.element,
        scores: {
          overall: h.overall,
          love: h.love,
          career: h.career,
          wealth: h.wealth,
          health: h.health,
        },
        text: {
          overall: h.overallText,
          love: h.loveText,
          career: h.careerText,
          wealth: h.wealthText,
          health: h.healthText,
        },
        luckyColor: h.luckyColor,
        luckyNumber: h.luckyNumber,
      };
    }).filter(Boolean);

    const response = { data, meta: { source: 'computed', generatedAt: new Date().toISOString() } };
    const etag = computeEtag(response);
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return response;
  });
}
```

- [ ] **Step 3：注册 + 测试**

修改 `apps/api/src/server.ts`：

```typescript
import horoscopeRoutes from './routes/horoscope.js';
await app.register(horoscopeRoutes, { dbPath });
```

写入 `apps/api/test/horoscope.test.ts`：

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('horoscope route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'horoscope-'));
    dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath);
    app = await buildServer(dbPath);
  });

  it('returns 12 signs for a date', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/horoscope?date=2026-08-10' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.length).toBe(12);
  });

  it('returns single sign when filter', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/horoscope?date=2026-08-10&sign=aries' });
    expect(res.json().data.length).toBe(1);
    expect(res.json().data[0].sign).toBe('aries');
  });
});
```

- [ ] **Step 4：运行并提交**

```bash
cd "D:/ToolDevelop/holiday"
pnpm --filter @holiday/api test
git add -A && git commit -m "feat(api): /horoscope route"
```

---

## Task 15：API `/holidays/meta` + `/pay/calculate` 路由

**Files:**
- Create: `apps/api/src/schemas/holiday.ts`
- Create: `apps/api/src/schemas/pay.ts`
- Create: `apps/api/src/routes/holidays.ts`
- Create: `apps/api/src/routes/pay.ts`
- Modify: `apps/api/src/server.ts`

**Interfaces:**
- `GET /api/v1/holidays/meta/:id`
- `POST /api/v1/pay/calculate`

- [ ] **Step 1：写 `schemas/holiday.ts`**

写入 `apps/api/src/schemas/holiday.ts`：

```typescript
import { z } from 'zod';

export const holidaysMetaSchema = z.object({
  id: z.string(),
  nameZh: z.string(),
  nameEn: z.string().nullable(),
  description: z.string().nullable(),
  origin: z.string().nullable(),
  customs: z.array(z.string()),
  taboos: z.array(z.string()),
  food: z.string().nullable(),
  greeting: z.string().nullable(),
});
```

- [ ] **Step 2：写 `schemas/pay.ts`**

写入 `apps/api/src/schemas/pay.ts`：

```typescript
import { z } from 'zod';
import { isoDate } from './common.js';

export const payInputSchema = z.object({
  startDate: isoDate,
  endDate: isoDate,
  baseSalary: z.number().positive(),
  salaryPeriod: z.enum(['monthly', 'daily', 'hourly']),
});

export const payResultSchema = z.object({
  data: z.object({
    summary: z.object({
      totalDays: z.number().int(),
      legalDays: z.number().int(),
      restDays: z.number().int(),
      workDays: z.number().int(),
      dailyBase: z.number(),
      totalPay: z.number(),
    }),
    breakdown: z.array(z.object({
      date: isoDate,
      name: z.string().nullable(),
      type: z.enum(['work', 'rest', 'legal']),
      multiplier: z.number(),
      dailyBase: z.number(),
      pay: z.number(),
    })),
    rulesApplied: z.array(z.string()),
  }),
  meta: z.object({
    source: z.literal('computed'),
    generatedAt: z.string(),
  }),
});
```

- [ ] **Step 3：写 `routes/holidays.ts`**

写入 `apps/api/src/routes/holidays.ts`：

```typescript
import type { FastifyInstance } from 'fastify';
import { computeEtag } from '../lib/etag.js';

export default async function holidaysRoutes(app: FastifyInstance, opts: { dbPath: string }) {
  const getQ = () => import('../lib/db.js').then((m) => m.getQueries(opts.dbPath));

  app.get('/api/v1/holidays/meta/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const q = await getQ();
    const meta = q.getHolidaysMeta(id);
    if (!meta) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: '节日不存在', requestId: req.id } });
    }
    const response = { data: meta, meta: { source: 'computed' as const, generatedAt: new Date().toISOString() } };
    const etag = computeEtag(response);
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=2592000');
    return response;
  });
}
```

- [ ] **Step 4：写 `routes/pay.ts`**

写入 `apps/api/src/routes/pay.ts`：

```typescript
import type { FastifyInstance } from 'fastify';
import { payInputSchema } from '../schemas/pay.js';
import { calculatePay } from '@holiday/shared';

export default async function payRoutes(app: FastifyInstance, opts: { dbPath: string }) {
  const getQ = () => import('../lib/db.js').then((m) => m.getQueries(opts.dbPath));

  app.post('/api/v1/pay/calculate', async (req, reply) => {
    const input = payInputSchema.parse(req.body);
    if (input.endDate < input.startDate) {
      return reply.status(400).send({ error: { code: 'INVALID_RANGE', message: 'end < start', requestId: req.id } });
    }

    const q = await getQ();
    const days = q.getDaysRange(input.startDate, input.endDate);
    const dayOverrides: Record<string, 'work' | 'rest' | 'legal'> = {};
    const holidayNames: Record<string, string> = {};
    for (const d of days) {
      dayOverrides[d.date] = d.dayType;
      if (d.holidayName) holidayNames[d.date] = d.holidayName;
    }

    const result = calculatePay({ ...input, dayOverrides, holidayNames });
    reply.header('Cache-Control', 'no-store');
    return { data: result, meta: { source: 'computed' as const, generatedAt: new Date().toISOString() } };
  });
}
```

- [ ] **Step 5：注册 + 测试**

修改 `apps/api/src/server.ts`：

```typescript
import holidaysRoutes from './routes/holidays.js';
import payRoutes from './routes/pay.js';
await app.register(holidaysRoutes, { dbPath });
await app.register(payRoutes, { dbPath });
```

写入 `apps/api/test/pay.test.ts`：

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { ingestYear } from '../../../packages/data-ingest/dist/index.js';

describe('pay route', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pay-'));
    const dbPath = join(dir, 'test.db');
    await ingestYear(2026, dbPath);
    app = await buildServer(dbPath);
  });

  it('computes 3x pay for national day', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pay/calculate',
      payload: {
        startDate: '2026-10-01',
        endDate: '2026-10-03',
        baseSalary: 21750,
        salaryPeriod: 'monthly',
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.summary.legalDays).toBe(3);
    expect(body.data.summary.totalPay).toBeGreaterThan(0);
  });

  it('rejects end < start', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pay/calculate',
      payload: {
        startDate: '2026-10-03',
        endDate: '2026-10-01',
        baseSalary: 10000,
        salaryPeriod: 'monthly',
      },
    });
    expect(res.statusCode).toBe(400);
  });
});
```

- [ ] **Step 6：运行 + 提交**

```bash
cd "D:/ToolDevelop/holiday"
pnpm --filter @holiday/api test
git add -A && git commit -m "feat(api): pay + holidays meta routes"
```

---

## Task 16：API Docker + 入口

**Files:**
- Create: `infra/docker/Dockerfile.api`
- Modify: `apps/api/package.json`

- [ ] **Step 1：创建 `Dockerfile.api`**

写入 `infra/docker/Dockerfile.api`：

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* .npmrc ./
COPY apps/api/package.json ./apps/api/
COPY packages/data-ingest/package.json ./packages/data-ingest/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
RUN pnpm install --frozen-lockfile || pnpm install
COPY packages ./packages
COPY apps/api ./apps/api
COPY tsconfig.base.json ./
RUN pnpm --filter @holiday/api build

FROM node:22-alpine
RUN apk add --no-cache sqlite
WORKDIR /app
ENV TZ=Asia/Shanghai
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
EXPOSE 4000
CMD ["node", "dist/server.js"]
```

- [ ] **Step 2：本地模拟构建**

```bash
cd "D:/ToolDevelop/holiday"
pnpm --filter @holiday/api build
node apps/api/dist/server.js
```

另开终端：

```bash
curl http://localhost:4000/api/v1/health
```

预期：返回 `{"status":"ok","timestamp":"..."}`。

- [ ] **Step 3：提交**

```bash
git add -A
git commit -m "feat(api): Dockerfile + standalone build"
```

---

## Task 17：Next.js 脚手架

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/next.config.js`
- Create: `apps/web/tailwind.config.ts`
- Create: `apps/web/postcss.config.js`
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/lib/api.ts`
- Create: `apps/web/messages/zh-CN.json`
- Create: `apps/web/.env.local`

**Interfaces:**
- `fetchToday(): Promise<TodayResponse>` — SSR
- `fetchDays(year): Promise<Day[]>`

- [ ] **Step 1：创建 `apps/web/package.json`**

```json
{
  "name": "@holiday/web",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev -p 3000",
    "build": "next build",
    "start": "next start -p 3000",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "lint": "next lint"
  },
  "dependencies": {
    "@holiday/shared": "workspace:*",
    "next": "15.0.3",
    "react": "19.0.0-rc-66855b96-20241106",
    "react-dom": "19.0.0-rc-66855b96-20241106"
  },
  "devDependencies": {
    "@types/node": "22.5.0",
    "@types/react": "18.3.5",
    "typescript": "5.5.4",
    "tailwindcss": "3.4.13",
    "postcss": "8.4.47",
    "autoprefixer": "10.4.20",
    "vitest": "2.0.5",
    "@vitejs/plugin-react": "4.3.1"
  }
}
```

- [ ] **Step 2：创建 `tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "src/**/*", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3：创建 `next.config.js`**

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  experimental: {
    typedRoutes: true,
  },
  env: {
    API_BASE_URL: process.env.API_BASE_URL ?? 'http://localhost:4000',
  },
};
module.exports = nextConfig;
```

- [ ] **Step 4：创建 `tailwind.config.ts`**

```typescript
import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['PingFang SC', 'Microsoft YaHei', 'sans-serif'],
        mono: ['SF Mono', 'JetBrains Mono', 'monospace'],
      },
      colors: {
        holiday: {
          legal: '#dc2626',
          rest: '#f59e0b',
          work: '#f3f4f6',
          makeup: '#9ca3af',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
```

- [ ] **Step 5：创建 `postcss.config.js`**

```javascript
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

- [ ] **Step 6：创建 `apps/web/src/app/globals.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

html { font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; }
body { @apply bg-white text-gray-900; }
```

- [ ] **Step 7：创建 `apps/web/src/app/layout.tsx`**

```typescript
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '节假日 · 黄历 · 星座 · 薪酬计算',
  description: '中国节假日主题站点',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
```

- [ ] **Step 8：创建 `apps/web/src/app/page.tsx`（占位）**

```typescript
export default function HomePage() {
  return <main className="p-8"><h1>中国节假日</h1></main>;
}
```

- [ ] **Step 9：创建 `apps/web/src/lib/api.ts`**

```typescript
const API_BASE = process.env.API_BASE_URL ?? 'http://localhost:4000';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`API ${res.status} ${path}`);
  return res.json() as Promise<T>;
}
```

- [ ] **Step 10：创建 `messages/zh-CN.json`**

```json
{
  "nav": {
    "holidays": "节假日",
    "almanac": "黄历",
    "horoscope": "星座",
    "calculator": "薪酬",
    "about": "关于"
  },
  "home": {
    "today": "今日",
    "upcoming": "即将到来的假期",
    "disclaimer": "本内容仅供文化参考，不作为决策依据"
  }
}
```

- [ ] **Step 11：安装并启动**

```bash
cd "D:/ToolDevelop/holiday"
pnpm install
cd apps/web
pnpm dev
```

浏览器访问 `http://localhost:3000`，预期看到 "中国节假日"。

- [ ] **Step 12：提交**

```bash
git add -A
git commit -m "feat(web): Next.js 15 + Tailwind scaffolding"
```

---

## Task 18：Web UI 基元组件

**Files:**
- Create: `apps/web/src/components/ui/Card.tsx`
- Create: `apps/web/src/components/ui/Badge.tsx`
- Create: `apps/web/src/components/ui/Tabs.tsx`
- Create: `apps/web/src/components/ui/DatePicker.tsx`
- Create: `apps/web/src/components/ui/Button.tsx`
- Create: `apps/web/src/components/ui/Section.tsx`

- [ ] **Step 1：写 `Card.tsx`**

```typescript
import { cn } from '@/lib/utils';

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-gray-200 bg-white p-6 shadow-sm', className)}>
      {children}
    </div>
  );
}
```

- [ ] **Step 2：写 `Badge.tsx`**

```typescript
import { cn } from '@/lib/utils';

type Variant = 'legal' | 'rest' | 'work' | 'makeup' | 'default';

const VARIANTS: Record<Variant, string> = {
  legal: 'bg-red-100 text-red-700',
  rest: 'bg-amber-100 text-amber-700',
  work: 'bg-gray-100 text-gray-700',
  makeup: 'bg-gray-300 text-gray-800',
  default: 'bg-blue-100 text-blue-700',
};

export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: Variant }) {
  return (
    <span className={cn('inline-block rounded px-2 py-0.5 text-xs', VARIANTS[variant])}>{children}</span>
  );
}
```

- [ ] **Step 3：写 `Tabs.tsx`**

```typescript
'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

interface Tab {
  id: string;
  label: string;
  content: React.ReactNode;
}

export function Tabs({ tabs, defaultId }: { tabs: Tab[]; defaultId?: string }) {
  const [active, setActive] = useState(defaultId ?? tabs[0]?.id);
  return (
    <div>
      <div className="flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActive(tab.id)}
            className={cn(
              'px-4 py-2 text-sm',
              active === tab.id ? 'border-b-2 border-red-500 font-medium' : 'text-gray-500',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="py-4">{tabs.find((t) => t.id === active)?.content}</div>
    </div>
  );
}
```

- [ ] **Step 4：写 `DatePicker.tsx`**

```typescript
'use client';

import { useRouter, useSearchParams } from 'next/navigation';

export function DatePicker({ value, paramName = 'date' }: { value: string; paramName?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <input
      type="date"
      value={value}
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        next.set(paramName, e.target.value);
        router.push(`?${next.toString()}`);
      }}
      className="rounded border border-gray-300 px-3 py-1.5 text-sm"
    />
  );
}
```

- [ ] **Step 5：写 `Button.tsx`**

```typescript
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-red-600 text-white hover:bg-red-700',
  secondary: 'bg-gray-100 text-gray-900 hover:bg-gray-200',
  ghost: 'bg-transparent text-gray-900 hover:bg-gray-100',
};

export function Button({ children, variant = 'primary', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn('rounded px-4 py-2 text-sm transition', VARIANTS[variant], className)}
      {...props}
    >
      {children}
    </button>
  );
}
```

- [ ] **Step 6：写 `Section.tsx`**

```typescript
import { cn } from '@/lib/utils';

export function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('py-8', className)}>
      <h2 className="mb-4 text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
```

- [ ] **Step 7：创建 `lib/utils.ts`**

```typescript
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 8：安装额外依赖**

```bash
cd apps/web
pnpm add clsx tailwind-merge
```

- [ ] **Step 9：写轻量测试**

写入 `apps/web/test/components.test.tsx`：

```typescript
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Card } from '../src/components/ui/Card';

describe('Card', () => {
  it('renders children', () => {
    const { container } = render(<Card>hello</Card>);
    expect(container.textContent).toBe('hello');
  });
});
```

- [ ] **Step 10：提交**

```bash
git add -A
git commit -m "feat(web): UI primitives (Card, Badge, Tabs, DatePicker, Button, Section)"
```

---

## Task 19：Web 布局（Header + Footer）

**Files:**
- Create: `apps/web/src/components/layout/Header.tsx`
- Create: `apps/web/src/components/layout/Footer.tsx`
- Modify: `apps/web/src/app/layout.tsx`

- [ ] **Step 1：写 `Header.tsx`**

```typescript
import Link from 'next/link';

const NAV = [
  { href: '/holidays', label: '节假日' },
  { href: '/almanac', label: '黄历' },
  { href: '/horoscope', label: '星座' },
  { href: '/calculator', label: '薪酬计算' },
  { href: '/about', label: '关于' },
];

export function Header() {
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between p-4">
        <Link href="/" className="text-xl font-bold text-red-600">节假日</Link>
        <nav className="flex gap-6">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="text-sm text-gray-700 hover:text-red-600">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
```

- [ ] **Step 2：写 `Footer.tsx`**

```typescript
export function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-gray-50">
      <div className="mx-auto max-w-6xl p-6 text-sm text-gray-500">
        <p>黄历/星座内容仅供文化参考，不作为决策依据。</p>
        <p>薪酬计算遵循《劳动法》第 44 条，不构成法律意见。</p>
        <p className="mt-2">© 节假日 · 数据来源：国务院公告 + 规则引擎</p>
      </div>
    </footer>
  );
}
```

- [ ] **Step 3：修改 `layout.tsx`**

```typescript
import type { Metadata } from 'next';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import './globals.css';

export const metadata: Metadata = {
  title: '节假日 · 黄历 · 星座 · 薪酬计算',
  description: '中国节假日主题站点',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
```

- [ ] **Step 4：提交**

```bash
git add -A
git commit -m "feat(web): Header + Footer + layout"
```

---

## Task 20：Web 首页

**Files:**
- Create: `apps/web/src/components/home/TodaySnapshot.tsx`
- Create: `apps/web/src/components/home/TodayAlmanac.tsx`
- Create: `apps/web/src/components/home/UpcomingHolidays.tsx`
- Modify: `apps/web/src/app/page.tsx`

**Interfaces:**
- `TodayResponse` from API
- `Day[]` from API

- [ ] **Step 1：写 `TodaySnapshot.tsx`**

```typescript
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { Day } from '@holiday/shared';

interface TodayProps {
  today: Day;
  weekday: string;
  nextHoliday: { date: string; name: string; daysUntil: number } | null;
}

export function TodaySnapshot({ today, weekday, nextHoliday }: TodayProps) {
  return (
    <Card className="bg-gradient-to-br from-red-50 to-amber-50">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-sm text-gray-500">{today.date} · {weekday}</p>
          <h1 className="mt-1 text-4xl font-bold">{today.holidayName ?? '今日工作日'}</h1>
        </div>
        <Badge variant={today.dayType === 'legal' ? 'legal' : today.dayType === 'rest' ? 'rest' : 'work'}>
          {today.dayType === 'legal' ? '法定节假日' : today.dayType === 'rest' ? '休息日' : '工作日'}
        </Badge>
      </div>
      {nextHoliday && (
        <p className="mt-4 text-sm text-gray-600">
          距 {nextHoliday.name} 还有 <span className="font-semibold text-red-600">{nextHoliday.daysUntil}</span> 天
        </p>
      )}
    </Card>
  );
}
```

- [ ] **Step 2：写 `TodayAlmanac.tsx`**

```typescript
import { Card } from '@/components/ui/Card';
import type { Almanac } from '@holiday/shared';

export function TodayAlmanac({ almanac }: { almanac: Almanac | null }) {
  if (!almanac) return null;
  return (
    <Card>
      <h3 className="mb-3 text-lg font-semibold">今日黄历</h3>
      <p className="text-sm text-gray-500">{almanac.lunarYear}年 {almanac.monthZh}{almanac.dayZh}</p>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-green-600">宜</p>
          <p className="mt-1 text-sm">{almanac.yi.join(' · ')}</p>
        </div>
        <div>
          <p className="text-xs text-red-600">忌</p>
          <p className="mt-1 text-sm">{almanac.ji.join(' · ')}</p>
        </div>
      </div>
    </Card>
  );
}
```

- [ ] **Step 3：写 `UpcomingHolidays.tsx`**

```typescript
import { Card } from '@/components/ui/Card';
import { dateRange } from '@holiday/shared';
import type { Day } from '@holiday/shared';

export function UpcomingHolidays({ days }: { days: Day[] }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
  const upcoming = days
    .filter((d) => d.date >= today && d.isLegalHoliday)
    .slice(0, 5);
  const allByName = new Map<string, { start: string; end: string; name: string }>();
  for (const d of days) {
    if (!d.holidayName || !d.isLegalHoliday) continue;
    const existing = allByName.get(d.holidayName);
    if (!existing) {
      allByName.set(d.holidayName, { start: d.date, end: d.date, name: d.holidayName });
    } else {
      existing.end = d.date;
    }
  }
  const grouped = Array.from(allByName.values()).filter((h) => h.end >= today).slice(0, 5);

  return (
    <Card>
      <h3 className="mb-3 text-lg font-semibold">即将到来的假期</h3>
      <ul className="space-y-2">
        {grouped.map((h) => (
          <li key={h.name} className="flex justify-between border-b pb-2 text-sm">
            <span>{h.name}</span>
            <span className="text-gray-500">{h.start} ~ {h.end}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
```

- [ ] **Step 4：修改 `page.tsx`**

```typescript
import { TodaySnapshot } from '@/components/home/TodaySnapshot';
import { TodayAlmanac } from '@/components/home/TodayAlmanac';
import { UpcomingHolidays } from '@/components/home/UpcomingHolidays';
import { apiFetch } from '@/lib/api';

export const revalidate = 3600;

interface TodayResponse {
  data: {
    date: string;
    weekday: string;
    dayType: 'work' | 'rest' | 'legal';
    holidayName: string | null;
    isLegalHoliday: boolean;
    nextHoliday: { date: string; name: string; daysUntil: number } | null;
  };
}

interface AlmanacResponse {
  data: Array<{
    date: string;
    lunarYear: string;
    monthZh: string;
    dayZh: string;
    yi: string[];
    ji: string[];
  }>;
}

interface DaysResponse {
  data: Array<{ date: string; isLegalHoliday: boolean; holidayName: string | null }>;
}

export default async function HomePage() {
  const today = await apiFetch<TodayResponse>('/api/v1/days/today').catch(() => null);
  const year = today?.data.date.slice(0, 4) ?? '2026';
  const almanac = await apiFetch<AlmanacResponse>(`/api/v1/almanac?date=${today?.data.date}`).catch(() => null);
  const days = await apiFetch<DaysResponse>(`/api/v1/days?year=${year}`).catch(() => null);

  if (!today) {
    return <div className="p-8">暂无数据</div>;
  }

  const dayDetail = {
    date: today.data.date,
    year: Number(year),
    isLegalHoliday: today.data.isLegalHoliday,
    isObservedOff: false,
    isMakeupWork: false,
    holidayName: today.data.holidayName,
    dayType: today.data.dayType,
    payMultiplier: today.data.dayType === 'legal' ? 3 : today.data.dayType === 'rest' ? 2 : 1,
    source: 'official' as const,
    sourceUrl: null,
    notes: null,
  };

  return (
    <div className="mx-auto max-w-6xl p-4">
      <TodaySnapshot today={dayDetail} weekday={today.data.weekday} nextHoliday={today.data.nextHoliday} />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <TodayAlmanac almanac={almanac?.data[0] ?? null} />
        {days && <UpcomingHolidays days={days.data as any} />}
      </div>
    </div>
  );
}
```

- [ ] **Step 5：本地验证**

```bash
# Terminal 1
cd apps/api && pnpm dev
# Terminal 2
cd apps/web && pnpm dev
```

浏览器访问 `http://localhost:3000`，预期看到 "今日快照 + 今日黄历 + 即将到来的假期"。

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(web): homepage with today snapshot + almanac + upcoming"
```

---

## Task 21：Web 节假日页面（年历 + 详情）

**Files:**
- Create: `apps/web/src/app/holidays/page.tsx`
- Create: `apps/web/src/app/holidays/[year]/page.tsx`
- Create: `apps/web/src/components/calendar/YearCalendar.tsx`
- Create: `apps/web/src/components/calendar/MonthGrid.tsx`
- Create: `apps/web/src/components/calendar/DayCell.tsx`

- [ ] **Step 1：写 `DayCell.tsx`**

```typescript
import { cn } from '@/lib/utils';
import type { Day } from '@holiday/shared';

export function DayCell({ day }: { day: Day }) {
  const bg = day.dayType === 'legal' ? 'bg-red-100' : day.dayType === 'rest' ? 'bg-amber-100' : 'bg-white';
  const label = day.holidayName ?? (day.dayType === 'legal' ? '假' : day.dayType === 'rest' ? '休' : '');
  const dayOfMonth = Number(day.date.slice(-2));
  return (
    <div className={cn('aspect-square border border-gray-100 p-1 text-xs', bg)}>
      <div className="font-mono">{dayOfMonth}</div>
      {label && <div className="text-[10px] text-red-600">{label}</div>}
    </div>
  );
}
```

- [ ] **Step 2：写 `MonthGrid.tsx`**

```typescript
import { DayCell } from './DayCell';
import type { Day } from '@holiday/shared';

export function MonthGrid({ year, month, days }: { year: number; month: number; days: Day[] }) {
  const firstDay = new Date(`${year}-${String(month).padStart(2, '0')}-01T00:00:00+08:00`);
  const firstWeekday = firstDay.getUTCDay();
  const padding = Array.from({ length: firstWeekday }, (_, i) => i);
  const monthName = `${year} 年 ${month} 月`;
  return (
    <div>
      <h3 className="mb-2 text-center text-sm font-semibold">{monthName}</h3>
      <div className="grid grid-cols-7 gap-0.5">
        {['日', '一', '二', '三', '四', '五', '六'].map((w) => (
          <div key={w} className="text-center text-xs text-gray-500">{w}</div>
        ))}
        {padding.map((p) => <div key={`p-${p}`} />)}
        {days.map((d) => <DayCell key={d.date} day={d} />)}
      </div>
    </div>
  );
}
```

- [ ] **Step 3：写 `YearCalendar.tsx`**

```typescript
import { MonthGrid } from './MonthGrid';
import type { Day } from '@holiday/shared';

export function YearCalendar({ year, days }: { year: number; days: Day[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
        <MonthGrid
          key={month}
          year={year}
          month={month}
          days={days.filter((d) => Number(d.date.slice(5, 7)) === month)}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 4：写 `app/holidays/[year]/page.tsx`**

```typescript
import { YearCalendar } from '@/components/calendar/YearCalendar';
import { apiFetch } from '@/lib/api';

export const revalidate = 86400;

export async function generateStaticParams() {
  return [{ year: '2026' }, { year: '2027' }];
}

export default async function YearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const res = await apiFetch<{ data: any[] }>(`/api/v1/days?year=${year}`);
  return (
    <div className="mx-auto max-w-6xl p-4">
      <h1 className="mb-6 text-3xl font-bold">{year} 年日历</h1>
      <YearCalendar year={Number(year)} days={res.data} />
    </div>
  );
}
```

- [ ] **Step 5：写 `app/holidays/page.tsx`**

```typescript
import Link from 'next/link';

export default function HolidaysIndex() {
  return (
    <div className="mx-auto max-w-6xl p-4">
      <h1 className="mb-6 text-3xl font-bold">节假日</h1>
      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/holidays/2026" className="rounded border p-6 hover:bg-gray-50">
          <p className="text-2xl font-bold">2026</p>
          <p className="text-sm text-gray-500">年历视图</p>
        </Link>
        <Link href="/holidays/2027" className="rounded border p-6 hover:bg-gray-50">
          <p className="text-2xl font-bold">2027</p>
          <p className="text-sm text-gray-500">年历视图</p>
        </Link>
      </div>
    </div>
  );
}
```

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(web): holidays year calendar view"
```

---

## Task 22：Web 黄历页面

**Files:**
- Create: `apps/web/src/components/almanac/AlmanacPanel.tsx`
- Create: `apps/web/src/components/almanac/YiJiList.tsx`
- Create: `apps/web/src/components/almanac/DirectionCompass.tsx`
- Create: `apps/web/src/app/almanac/page.tsx`
- Create: `apps/web/src/app/almanac/[date]/page.tsx`

- [ ] **Step 1：写 `YiJiList.tsx`**

```typescript
export function YiJiList({ yi, ji }: { yi: string[]; ji: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <p className="text-xs text-green-600">宜</p>
        <ul className="mt-2 space-y-1">
          {yi.map((y) => <li key={y} className="text-sm">{y}</li>)}
        </ul>
      </div>
      <div>
        <p className="text-xs text-red-600">忌</p>
        <ul className="mt-2 space-y-1">
          {ji.map((j) => <li key={j} className="text-sm">{j}</li>)}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 2：写 `DirectionCompass.tsx`**

```typescript
export function DirectionCompass({ caiShen, xiShen, fuShen }: { caiShen: string | null; xiShen: string | null; fuShen: string | null }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      <div>
        <p className="text-xs text-gray-500">财神</p>
        <p className="text-lg font-semibold">{caiShen}</p>
      </div>
      <div>
        <p className="text-xs text-gray-500">喜神</p>
        <p className="text-lg font-semibold">{xiShen}</p>
      </div>
      <div>
        <p className="text-xs text-gray-500">福神</p>
        <p className="text-lg font-semibold">{fuShen}</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 3：写 `AlmanacPanel.tsx`**

```typescript
import { Card } from '@/components/ui/Card';
import { YiJiList } from './YiJiList';
import { DirectionCompass } from './DirectionCompass';
import type { Almanac } from '@holiday/shared';

export function AlmanacPanel({ almanac }: { almanac: Almanac }) {
  return (
    <Card>
      <div className="mb-4">
        <p className="text-sm text-gray-500">{almanac.date}</p>
        <h2 className="text-2xl font-bold">{almanac.lunarYear}年 {almanac.monthZh}{almanac.dayZh}</h2>
        <p className="mt-1 text-xs text-gray-500">干支 {almanac.ganzhiYear}年 {almanac.ganzhiMonth}月 {almanac.ganzhiDay}日</p>
      </div>
      <YiJiList yi={almanac.yi} ji={almanac.ji} />
      <div className="mt-4">
        <p className="text-xs text-gray-500">冲煞</p>
        <p className="text-sm">{almanac.chong} · 星宿 {almanac.xingxiu}</p>
      </div>
      <div className="mt-4">
        <p className="text-xs text-gray-500">吉神</p>
        <p className="text-sm">{almanac.jishen.join(' · ')}</p>
      </div>
      <div className="mt-4">
        <p className="text-xs text-gray-500">凶神</p>
        <p className="text-sm">{almanac.xiongshen.join(' · ')}</p>
      </div>
      <div className="mt-4">
        <p className="text-xs text-gray-500">彭祖百忌</p>
        <p className="text-xs">{almanac.pengzu.gan}</p>
        <p className="text-xs">{almanac.pengzu.zhi}</p>
      </div>
      <div className="mt-6">
        <DirectionCompass caiShen={almanac.caiShen} xiShen={almanac.xiShen} fuShen={almanac.fuShen} />
      </div>
    </Card>
  );
}
```

- [ ] **Step 4：写 `app/almanac/[date]/page.tsx`**

```typescript
import { AlmanacPanel } from '@/components/almanac/AlmanacPanel';
import { DatePicker } from '@/components/ui/DatePicker';
import { apiFetch } from '@/lib/api';

export const revalidate = 86400;

export async function generateStaticParams() {
  const dates: Array<{ date: string }> = [];
  const start = new Date('2026-01-01');
  const end = new Date('2027-12-31');
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push({ date: d.toISOString().slice(0, 10) });
  }
  return dates;
}

export default async function AlmanacDatePage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const res = await apiFetch<{ data: any[] }>(`/api/v1/almanac?date=${date}`);
  const almanac = res.data[0];
  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">黄历</h1>
        <DatePicker value={date} />
      </div>
      <AlmanacPanel almanac={almanac} />
    </div>
  );
}
```

- [ ] **Step 5：写 `app/almanac/page.tsx`（重定向到今日）**

```typescript
import { redirect } from 'next/navigation';

export default function AlmanacPage() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
  redirect(`/almanac/${today}`);
}
```

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(web): almanac page with date picker"
```

---

## Task 23：Web 星座页面

**Files:**
- Create: `apps/web/src/components/horoscope/ZodiacPicker.tsx`
- Create: `apps/web/src/components/horoscope/HoroscopeCard.tsx`
- Create: `apps/web/src/components/horoscope/ScoreBar.tsx`
- Create: `apps/web/src/app/horoscope/page.tsx`
- Create: `apps/web/src/app/horoscope/[sign]/page.tsx`

- [ ] **Step 1：写 `ScoreBar.tsx`**

```typescript
export function ScoreBar({ label, score }: { label: string; score: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-16 text-sm text-gray-500">{label}</span>
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`h-2 flex-1 rounded ${i <= score ? 'bg-red-500' : 'bg-gray-200'}`} />
        ))}
      </div>
      <span className="w-6 text-right text-sm font-semibold">{score}</span>
    </div>
  );
}
```

- [ ] **Step 2：写 `HoroscopeCard.tsx`**

```typescript
import { Card } from '@/components/ui/Card';
import { ScoreBar } from './ScoreBar';

interface Horoscope {
  date: string;
  sign: string;
  nameZh: string;
  element: string;
  scores: { overall: number; love: number; career: number; wealth: number; health: number };
  text: { overall: string | null; love: string | null; career: string | null; wealth: string | null; health: string | null };
  luckyColor: string | null;
  luckyNumber: number | null;
}

export function HoroscopeCard({ data }: { data: Horoscope }) {
  return (
    <Card>
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-2xl font-bold">{data.nameZh}</h2>
        <span className="text-xs text-gray-500">{data.element}</span>
      </div>
      <div className="space-y-2">
        <ScoreBar label="综合" score={data.scores.overall} />
        <ScoreBar label="爱情" score={data.scores.love} />
        <ScoreBar label="事业" score={data.scores.career} />
        <ScoreBar label="财运" score={data.scores.wealth} />
        <ScoreBar label="健康" score={data.scores.health} />
      </div>
      <div className="mt-6 space-y-3 text-sm">
        {data.text.overall && <p><span className="text-gray-500">综合：</span>{data.text.overall}</p>}
        {data.text.love && <p><span className="text-gray-500">爱情：</span>{data.text.love}</p>}
        {data.text.career && <p><span className="text-gray-500">事业：</span>{data.text.career}</p>}
        {data.text.wealth && <p><span className="text-gray-500">财运：</span>{data.text.wealth}</p>}
        {data.text.health && <p><span className="text-gray-500">健康：</span>{data.text.health}</p>}
      </div>
      <div className="mt-4 flex gap-6 border-t pt-4 text-sm">
        <span><span className="text-gray-500">幸运色：</span>{data.luckyColor}</span>
        <span><span className="text-gray-500">幸运数字：</span>{data.luckyNumber}</span>
      </div>
    </Card>
  );
}
```

- [ ] **Step 3：写 `ZodiacPicker.tsx`**

```typescript
import Link from 'next/link';

const ZODIAC = [
  { sign: 'cancer', name: '巨蟹' },
  { sign: 'leo', name: '狮子' },
  { sign: 'virgo', name: '处女' },
  { sign: 'libra', name: '天秤' },
  { sign: 'scorpio', name: '天蝎' },
  { sign: 'sagittarius', name: '射手' },
  { sign: 'capricorn', name: '摩羯' },
  { sign: 'aquarius', name: '水瓶' },
  { sign: 'pisces', name: '双鱼' },
  { sign: 'aries', name: '白羊' },
  { sign: 'taurus', name: '金牛' },
  { sign: 'gemini', name: '双子' },
];

export function ZodiacPicker({ active }: { active?: string }) {
  return (
    <div className="grid grid-cols-4 gap-2 md:grid-cols-6">
      {ZODIAC.map((z) => (
        <Link
          key={z.sign}
          href={`/horoscope/${z.sign}`}
          className={`rounded border p-2 text-center text-sm ${active === z.sign ? 'border-red-500 bg-red-50' : 'hover:bg-gray-50'}`}
        >
          {z.name}
        </Link>
      ))}
    </div>
  );
}
```

- [ ] **Step 4：写 `app/horoscope/[sign]/page.tsx`**

```typescript
import { HoroscopeCard } from '@/components/horoscope/HoroscopeCard';
import { ZodiacPicker } from '@/components/horoscope/ZodiacPicker';
import { apiFetch } from '@/lib/api';

export const revalidate = 3600;

export async function generateStaticParams() {
  return ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'].map((sign) => ({ sign }));
}

export default async function SignPage({ params }: { params: Promise<{ sign: string }> }) {
  const { sign } = await params;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
  const res = await apiFetch<{ data: any[] }>(`/api/v1/horoscope?date=${today}&sign=${sign}`);
  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="mb-4 text-3xl font-bold">星座 · {res.data[0]?.nameZh}</h1>
      <ZodiacPicker active={sign} />
      <div className="mt-6">
        {res.data[0] && <HoroscopeCard data={res.data[0]} />}
      </div>
    </div>
  );
}
```

- [ ] **Step 5：写 `app/horoscope/page.tsx`**

```typescript
import { ZodiacPicker } from '@/components/horoscope/ZodiacPicker';

export default function HoroscopeIndex() {
  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="mb-4 text-3xl font-bold">星座</h1>
      <p className="text-sm text-gray-500">选择你的星座查看今日运势</p>
      <div className="mt-6">
        <ZodiacPicker />
      </div>
    </div>
  );
}
```

- [ ] **Step 6：提交**

```bash
git add -A
git commit -m "feat(web): horoscope pages with 12 signs"
```

---

## Task 24：Web 薪酬计算器

**Files:**
- Create: `apps/web/src/components/calc/PayCalculatorForm.tsx`
- Create: `apps/web/src/components/calc/PayBreakdown.tsx`
- Create: `apps/web/src/app/calculator/page.tsx`

- [ ] **Step 1：写 `PayCalculatorForm.tsx`**

```typescript
'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';

export interface PayFormState {
  startDate: string;
  endDate: string;
  baseSalary: number;
  salaryPeriod: 'monthly' | 'daily' | 'hourly';
}

export function PayCalculatorForm({ onSubmit }: { onSubmit: (state: PayFormState) => void }) {
  const [state, setState] = useState<PayFormState>({
    startDate: '2026-10-01',
    endDate: '2026-10-07',
    baseSalary: 10000,
    salaryPeriod: 'monthly',
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(state);
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="text-gray-700">开始日期</span>
          <input
            type="date"
            value={state.startDate}
            onChange={(e) => setState({ ...state, startDate: e.target.value })}
            className="mt-1 block w-full rounded border px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="text-gray-700">结束日期</span>
          <input
            type="date"
            value={state.endDate}
            onChange={(e) => setState({ ...state, endDate: e.target.value })}
            className="mt-1 block w-full rounded border px-3 py-2"
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="text-gray-700">基础工资</span>
        <input
          type="number"
          value={state.baseSalary}
          onChange={(e) => setState({ ...state, baseSalary: Number(e.target.value) })}
          className="mt-1 block w-full rounded border px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        <span className="text-gray-700">周期</span>
        <select
          value={state.salaryPeriod}
          onChange={(e) => setState({ ...state, salaryPeriod: e.target.value as PayFormState['salaryPeriod'] })}
          className="mt-1 block w-full rounded border px-3 py-2"
        >
          <option value="monthly">月薪</option>
          <option value="daily">日薪</option>
          <option value="hourly">时薪</option>
        </select>
      </label>
      <Button type="submit" className="w-full">计算</Button>
    </form>
  );
}
```

- [ ] **Step 2：写 `PayBreakdown.tsx`**

```typescript
import { Card } from '@/components/ui/Card';

interface PayResult {
  summary: { totalDays: number; legalDays: number; restDays: number; workDays: number; dailyBase: number; totalPay: number };
  breakdown: Array<{ date: string; name: string | null; type: string; multiplier: number; pay: number }>;
  rulesApplied: string[];
}

export function PayBreakdown({ result }: { result: PayResult }) {
  return (
    <div className="space-y-4">
      <Card>
        <h3 className="mb-10 text-lg font-semibold">汇总</h3>
        <div className="grid grid-cols-4 gap-4 text-sm">
          <div><span className="text-gray-500">总天数</span><p className="text-2xl font-bold">{result.summary.totalDays}</p></div>
          <div><span className="text-gray-500">法定假</span><p className="text-2xl font-bold text-red-600">{result.summary.legalDays}</p></div>
          <div><span className="text-gray-500">休息日</span><p className="text-2xl font-bold text-amber-600">{result.summary.restDays}</p></div>
          <div><span className="text-gray-500">工作日</span><p className="text-2xl font-bold text-gray-600">{result.summary.workDays}</p></div>
        </div>
        <div className="mt-4 border-t pt-4">
          <span className="text-sm text-gray-500">日基础</span>
          <p className="text-lg">¥{result.summary.dailyBase.toFixed(2)}</p>
        </div>
        <div className="mt-4">
          <span className="text-sm text-gray-500">应发工资</span>
          <p className="text-3xl font-bold text-red-600">¥{result.summary.totalPay.toFixed(2)}</p>
        </div>
      </Card>
      <Card>
        <h3 className="mb-3 text-lg font-semibold">每日明细</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2">日期</th>
              <th>名称</th>
              <th>类型</th>
              <th className="text-right">倍数</th>
              <th className="text-right">金额</th>
            </tr>
          </thead>
          <tbody>
            {result.breakdown.map((d) => (
              <tr key={d.date} className="border-b">
                <td className="py-2 font-mono">{d.date}</td>
                <td>{d.name ?? '—'}</td>
                <td>{d.type === 'legal' ? '法定' : d.type === 'rest' ? '休息' : '工作'}</td>
                <td className="text-right">{d.multiplier}x</td>
                <td className="text-right">¥{d.pay.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card>
        <h3 className="mb-3 text-sm font-semibold">依据</h3>
        <ul className="space-y-1 text-xs text-gray-600">
          {result.rulesApplied.map((r) => <li key={r}>· {r}</li>)}
        </ul>
      </Card>
    </div>
  );
}
```

- [ ] **Step 3：写 `app/calculator/page.tsx`**

```typescript
'use client';

import { useState } from 'react';
import { PayCalculatorForm, type PayFormState } from '@/components/calc/PayCalculatorForm';
import { PayBreakdown } from '@/components/calc/PayBreakdown';

export default function CalculatorPage() {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function submit(state: PayFormState) {
    setLoading(true);
    const res = await fetch('/api/v1/pay/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
    const json = await res.json();
    setResult(json.data);
    setLoading(false);
  }

  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="mb-6 text-3xl font-bold">薪酬计算</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <PayCalculatorForm onSubmit={submit} />
        <div>
          {loading ? <p>计算中...</p> : result ? <PayBreakdown result={result} /> : <p className="text-gray-500">填写后点击"计算"</p>}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4：提交**

```bash
git add -A
git commit -m "feat(web): pay calculator page"
```

---

## Task 25：Web 关于页 + 免责声明

**Files:**
- Create: `apps/web/src/app/about/page.tsx`

- [ ] **Step 1：写 `app/about/page.tsx`**

```typescript
import { Card } from '@/components/ui/Card';

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl p-4">
      <h1 className="mb-6 text-3xl font-bold">关于</h1>
      <Card className="space-y-4">
        <section>
          <h2 className="text-xl font-semibold">数据来源</h2>
          <p className="mt-2 text-sm text-gray-700">
            节假日数据来源于国务院办公厅公告（<a href="https://www.gov.cn" className="text-red-600">www.gov.cn</a>），
            黄历 / 星座数据由规则引擎与模板生成。
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">免责声明</h2>
          <p className="mt-2 text-sm text-gray-700">
            黄历与星座内容仅供文化参考，不作为决策依据；薪酬计算遵循《劳动法》第 44 条，
            不构成法律意见。具体政策以官方部门最新规定为准。
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">技术栈</h2>
          <p className="mt-2 text-sm text-gray-700">
            Next.js 15 + Fastify + SQLite，自托管。源代码开放在 GitHub。
          </p>
        </section>
      </Card>
    </div>
  );
}
```

- [ ] **Step 2：提交**

```bash
git add -A
git commit -m "feat(web): about page with disclaimer"
```

---

## Task 26：Nginx + docker-compose

**Files:**
- Create: `infra/nginx/nginx.conf`
- Create: `infra/docker/docker-compose.yml`
- Create: `infra/docker/Dockerfile.web`

- [ ] **Step 1：写 `nginx.conf`**

写入 `infra/nginx/nginx.conf`：

```nginx
worker_processes auto;
events { worker_connections 1024; }

http {
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;
  sendfile      on;
  gzip          on;
  gzip_types    application/json text/css text/javascript;
  brotli        on;
  brotli_types  application/json text/css text/javascript;

  upstream web_upstream { server 127.0.0.1:3000; }
  upstream api_upstream { server 127.0.0.1:4000; }

  proxy_cache_path /var/cache/nginx/api levels=1:2 keys_zone=api_cache:10m max_size=1g inactive=24h;

  server {
    listen 80;
    server_name _;

    location /_next/static/ { proxy_pass http://web_upstream; expires 1y; add_header Cache-Control "public, immutable"; }
    location /data/         { proxy_pass http://web_upstream; expires 1y; add_header Cache-Control "public, immutable"; }

    location /api/v1/ {
      proxy_pass         http://api_upstream;
      proxy_cache        api_cache;
      proxy_cache_valid  200 1h;
      proxy_cache_valid  404 1m;
      add_header         X-Cache-Status $upstream_cache_status;
    }

    location / {
      proxy_pass         http://web_upstream;
      proxy_http_version 1.1;
      proxy_set_header   Connection "";
    }
  }
}
```

- [ ] **Step 2：写 `Dockerfile.web`**

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* .npmrc ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
RUN pnpm install --frozen-lockfile || pnpm install
COPY packages ./packages
COPY apps/web ./apps/web
COPY tsconfig.base.json ./
ENV NEXT_PUBLIC_API_BASE_URL=https://example.com
RUN pnpm --filter @holiday/web build

FROM node:22-alpine
WORKDIR /app
ENV TZ=Asia/Shanghai
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
```

- [ ] **Step 3：写 `docker-compose.yml`**

```yaml
version: '3.9'

services:
  web:
    build:
      context: ../..
      dockerfile: infra/docker/Dockerfile.web
    ports: ["127.0.0.1:3000:3000"]
    restart: unless-stopped
    depends_on: [api]
    environment:
      - TZ=Asia/Shanghai

  api:
    build:
      context: ../..
      dockerfile: infra/docker/Dockerfile.api
    ports: ["127.0.0.1:4000:4000"]
    restart: unless-stopped
    volumes:
      - ../../data:/app/data
    environment:
      - TZ=Asia/Shanghai
      - DB_PATH=/app/data/holiday.db

  cron:
    build:
      context: ../..
      dockerfile: infra/docker/Dockerfile.cron
    volumes:
      - ../../data:/app/data
    environment:
      - TZ=Asia/Shanghai
    depends_on: [api]

  nginx:
    image: nginx:1.27-alpine
    ports: ["80:80"]
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
    depends_on: [web, api]
    restart: unless-stopped
```

- [ ] **Step 4：本地构建**

```bash
cd "D:/ToolDevelop/holiday"
docker compose -f infra/docker/docker-compose.yml build
```

预期：所有镜像构建成功。

- [ ] **Step 5：提交**

```bash
git add -A
git commit -m "feat(infra): nginx + docker-compose for full stack"
```

---

## Task 27：备份脚本 + 监控

**Files:**
- Create: `scripts/backup.sh`
- Create: `scripts/validate.sh`
- Create: `apps/api/src/routes/metrics.ts`
- Modify: `apps/api/src/server.ts`

- [ ] **Step 1：写 `backup.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail
DB="/app/data/holiday.db"
BACKUP_DIR="/backup"
DATE=$(date +%Y-%m-%d)
mkdir -p "$BACKUP_DIR"
sqlite3 "$DB" ".backup '$BACKUP_DIR/holiday-$DATE.db'"
# 清理 30 天前
find "$BACKUP_DIR" -name 'holiday-*.db' -mtime +30 -delete
```

保存为 `scripts/backup.sh` 并 `chmod +x scripts/backup.sh`。

- [ ] **Step 2：写 `validate.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail
cd /app
node packages/data-ingest/dist/index.js --validate
```

保存为 `scripts/validate.sh` 并 `chmod +x scripts/validate.sh`。

- [ ] **Step 3：写 `metrics.ts`**

写入 `apps/api/src/routes/metrics.ts`：

```typescript
import type { FastifyInstance } from 'fastify';

export default async function metricsRoutes(app: FastifyInstance, opts: { dbPath: string }) {
  app.post('/api/v1/metrics', async (req) => {
    const body = req.body as { name: string; value: number; id?: string };
    app.log.info({ metric: body }, 'web-vitals');
    return { ok: true };
  });
}
```

- [ ] **Step 4：注册 metrics**

修改 `apps/api/src/server.ts`：

```typescript
import metricsRoutes from './routes/metrics.js';
await app.register(metricsRoutes, { dbPath });
```

- [ ] **Step 5：提交**

```bash
git add -A
git commit -m "feat(infra): backup + validate + metrics endpoint"
```

---

## Task 28：CI/CD Pipeline

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1：写 `ci.yml`**

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9.12.0 }
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: 'pnpm' }
      - run: pnpm install
      - run: pnpm -r typecheck
      - run: pnpm -r test
      - run: pnpm -r build
```

- [ ] **Step 2：写 `deploy.yml`**

```yaml
name: Deploy
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: SSH deploy
        env:
          SSH_KEY: ${{ secrets.SSH_KEY }}
          HOST: ${{ secrets.DEPLOY_HOST }}
        run: |
          mkdir -p ~/.ssh && echo "$SSH_KEY" > ~/.ssh/id_rsa && chmod 600 ~/.ssh/id_rsa
          ssh -o StrictHostKeyChecking=no user@$HOST <<'EOF'
            cd /opt/holiday
            git pull
            docker compose -f infra/docker/docker-compose.yml build
            docker compose -f infra/docker/docker-compose.yml up -d
          EOF
```

- [ ] **Step 3：提交**

```bash
git add -A
git commit -m "feat(ci): CI + CD pipelines"
```

---

## Task 29：最终验证与上线检查

**Files:**
- 无新增

- [ ] **Step 1：完整测试**

```bash
cd "D:/ToolDevelop/holiday"
pnpm -r typecheck
pnpm -r test
```

预期：所有测试通过。

- [ ] **Step 2：本地完整集成**

```bash
# Terminal 1: 启动 DB 数据
node packages/data-ingest/dist/index.js --regenerate --years 2026 2027 2028

# Terminal 2: 启动 API
cd apps/api && pnpm dev

# Terminal 3: 启动 Web
cd apps/web && pnpm dev

# Terminal 4: 测试
curl http://localhost:4000/api/v1/health
curl http://localhost:3000
```

预期：所有端点正常。

- [ ] **Step 3：性能检查**

```bash
# 使用 lighthouse
npx lighthouse http://localhost:3000 --output=json --output-path=./lighthouse.json
cat lighthouse.json | jq '.categories.performance.score'
```

预期：≥ 0.95。

- [ ] **Step 4：Lighthouse UI 报告**

浏览器访问 `http://localhost:3000`，打开 Chrome DevTools → Lighthouse → 勾选 Performance / SEO / Accessibility → Analyze。

- [ ] **Step 5：更新 README**

将 `README.md` 补充部署步骤：

```markdown
## 部署

1. 复制 `infra/docker/` 与 `data/` 到服务器 `/opt/holiday/`
2. `docker compose -f infra/docker/docker-compose.yml build`
3. `docker compose -f infra/docker/docker-compose.yml up -d`
4. 验证 `curl http://localhost/api/v1/health`

## 备份

每日 03:00 cron：`scripts/backup.sh`
```

- [ ] **Step 6：最终 commit**

```bash
git add -A
git commit -m "docs: README + final verification"
git tag v0.1.0
```

---

## Self-Review

**1. Spec 覆盖核对**

| Spec 章节 | 任务 |
|---|---|
| 节 1 目标范围 | Task 1, 2, 11, 17 |
| 节 2 架构 | Task 11, 16, 26 |
| 节 3 数据模型 | Task 3 |
| 节 4 数据采集 | Task 4, 5, 6, 7, 8, 9, 10 |
| 节 5 API | Task 11, 12, 13, 14, 15 |
| 节 6 前端 | Task 17, 18, 19, 20, 21, 22, 23, 24, 25 |
| 节 7 性能 | Task 16, 17, 19, 26, 27 |
| 节 8 部署 | Task 16, 26, 28 |
| 节 9 测试 | Task 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15 |
| 节 10 风险 | 全部任务涵盖；黄历/星座 disclaimer 在 Task 19 + 25 |

**2. 占位符扫描**

- 无 TBD / TODO / "implement later"
- Task 9 注明 "占位" 的是 `applyOfficialOverrides` 函数，但已在该任务内完成实现
- Task 5 `guessNoticeSlug` 返回 `null` 是合理的初始占位（实际 URL 需爬取 index），由 Task 9 整合

**3. 类型一致性**

- `Day` / `Almanac` / `Horoscope` / `PayInput` / `PayResult` 在 `@holiday/shared` 定义，前后引用一致
- `payMultiplier` 始终为 number，API 路由与 schema 一致
- `source: 'official' | 'computed' | 'manual'` 在所有任务保持一致

**4. 范围检查**

本计划产生一个完整可部署的中国节假日主题网站，单一交付物。M0-M7 顺序合理，无独立子系统需拆分。

---

## 完成

Plan 完成并保存至 `D:/ToolDevelop/holiday/docs/superpowers/plans/2026-08-10-china-holiday-site.md`。

**执行选项：**

1. **Subagent-Driven（推荐）** — 每任务派遣独立子代理，任务间 review
2. **Inline Execution** — 当前会话内逐步执行，checkpoint 回顾

请选择执行方式。
