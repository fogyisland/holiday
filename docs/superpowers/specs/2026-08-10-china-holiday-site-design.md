# 中国节假日网站 — 设计文档

**日期**：2026-08-10
**状态**：等待用户审阅
**框架**：Next.js 15 + Fastify + SQLite
**部署**：自部署 Node.js + Nginx + CDN

## 1. 目标与范围

构建一个面向中国用户的节假日主题网站，包含四大模块：

1. **节假日信息**：法定节假日、调休安排、年历视图
2. **黄历**：每日宜/忌、冲煞、干支、方位、彭祖百忌
3. **星座**：12 星座每日运势（多维度评分 + 文本解读）
4. **薪酬计算**：根据《劳动法》第 44 条计算加班工资（3 倍/2 倍/1 倍）

### 1.1 明确范围

- **数据时间跨度**：当前年份 + 未来 2 年（数据库滚动 3 年窗口：T, T+1, T+2；历史年份保留供查询）
- **生成节奏**：每年 12 月 31 日 00:00（Asia/Shanghai）生成 T+1 与 T+2
- **用户访问**：匿名访问，无登录
- **语言**：仅简体中文（保留 i18n 命名空间）
- **法定依据**：薪酬计算遵循 21.75 月计薪天数 + 3 倍/2 倍规则
- **时区**：服务器、数据库、API、Web、前端展示统一 `Asia/Shanghai`（UTC+8）
- **免责声明**：黄历与星座内容标注"娱乐/文化参考"，不作为决策依据；薪酬计算不构成法律意见

### 1.2 明确非范围

- 个税 / 社保计算（仅提供基础倍数和应发总额）
- 用户登录 / 跨设备同步
- 评论 / 订阅 / 通知
- 农历年节假日之外的少数民族节日（藏历、回历等）

## 2. 架构

### 2.1 进程与组件

```
┌──────────────────────────────────────────────────────────┐
│  CDN（Cloudflare / 国内 CDN）— 静态缓存 + Brotli + HTTP/3│
└────────────────────┬─────────────────────────────────────┘
                     │
           ┌─────────┴─────────┐
           ▼                   ▼
    ┌──────────────┐     ┌────────────────────────┐
    │  Next.js Web │     │  Fastify API           │
    │  App Router  │     │  /api/v1/...           │
    │  端口 3000   │     │  端口 4000             │
    │  SSG + RSC   │     │  ETag + s-maxage       │
    └──────┬───────┘     └──────────┬─────────────┘
           │                        │
           └────────────┬───────────┘
                        ▼
              ┌──────────────────────┐
              │  SQLite (只读, 文件) │
              │  /data/holiday.db   │
              └──────────────────────┘
                        ▲
                        │ cron / 构建时
              ┌─────────┴──────────────────────────┐
              │  data-ingest (Node.js 脚本)        │
              │  - 抓取 gov.cn 节假日通知           │
              │  - 农历/干支转换                    │
              │  - 黄历规则引擎                     │
              │  - 星座模板引擎                     │
              └────────────────────────────────────┘
```

### 2.2 仓库结构

```
holiday/
├─ apps/
│  ├─ web/              # Next.js 15 App Router
│  └─ api/              # Fastify 4 + TypeScript
├─ packages/
│  ├─ data-ingest/      # 数据采集与生成
│  ├─ shared/           # 共享类型 + 工具
│  └─ db/               # SQLite schema + 查询封装
├─ data/
│  ├─ holiday.db        # 运行时数据库
│  ├─ snapshots/        # 历史快照（兜底）
│  └─ announcements/    # gov.cn 公告归档
├─ infra/
│  ├─ nginx/            # 反向代理配置
│  ├─ docker/           # Dockerfile
│  └─ systemd/          # 服务单元文件
├─ docs/superpowers/
│  └─ specs/
└─ package.json         # pnpm workspace
```

### 2.3 关键依赖

| 组件 | 选型 | 理由 |
|---|---|---|
| 前端框架 | Next.js 15 App Router | RSC、ISR、SSG |
| API 框架 | Fastify 4 | 性能、schema 校验 |
| 数据库 | SQLite（WAL） | 零运维、读性能强 |
| 农历 | `lunar-javascript` | 成熟库 |
| HTML 解析 | `cheerio` | gov.cn 通知解析 |
| 校验 | Zod | 共享类型 + 运行时校验 |
| 测试 | Vitest + Playwright | 速度 + e2e |
| 容器 | Docker + docker-compose | 部署一致性 |

## 3. 数据模型

### 3.1 `days`（每日一录 · 节假日 + 调休基础）

```sql
CREATE TABLE days (
  date TEXT PRIMARY KEY,              -- ISO 'YYYY-MM-DD'
  year INTEGER NOT NULL,
  is_legal_holiday INTEGER NOT NULL,  -- 法定节假日
  is_observed_off INTEGER NOT NULL,   -- 与法定相连的休息日
  is_makeup_work INTEGER NOT NULL,    -- 调休补班
  holiday_name TEXT,                  -- '春节' / '国庆节' / NULL
  day_type TEXT NOT NULL,             -- 'work' | 'rest' | 'legal'
  pay_multiplier REAL NOT NULL,       -- 3 / 2 / 1
  source TEXT NOT NULL,               -- 'official' | 'computed'
  source_url TEXT,
  notes TEXT
);
CREATE INDEX idx_days_year ON days(year);
```

| `day_type` | 含义 | `pay_multiplier` |
|---|---|---|
| `legal` | 法定节假日 | 3 |
| `rest` | 休息日（周末或与法定相连） | 2 |
| `work` | 工作日（含调休补班） | 1 |

### 3.2 `almanac`（黄历，每日）

```sql
CREATE TABLE almanac (
  date TEXT PRIMARY KEY,
  lunar_year TEXT,
  lunar_month INTEGER,
  lunar_day INTEGER,
  month_zh TEXT,                -- '七月'
  day_zh TEXT,                  -- '廿七'
  ganzhi_year TEXT,
  ganzhi_month TEXT,
  ganzhi_day TEXT,
  yi TEXT,                       -- JSON 数组
  ji TEXT,                       -- JSON 数组
  chong TEXT,                    -- '冲鼠煞北'
  xingxiu TEXT,                  -- '心宿'
  jishen TEXT,                   -- JSON 数组
  xiongshen TEXT,                -- JSON 数组
  cai_shen TEXT,
  xi_shen TEXT,
  fu_shen TEXT,
  pengzu TEXT,                   -- JSON
  source TEXT                    -- 'computed' | 'manual'
);
```

### 3.3 `horoscope`（星座，每日 × 12 星座）

```sql
CREATE TABLE horoscope (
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
  source TEXT,
  PRIMARY KEY (date, sign)
);
```

### 3.4 `zodiac_signs`（星座元数据 · 静态）

```sql
CREATE TABLE zodiac_signs (
  sign TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  date_from TEXT,
  date_to TEXT,
  element TEXT
);
```

12 行，初始化时插入。

### 3.5 `holidays_meta`（节日文化 · 静态参考）

```sql
CREATE TABLE holidays_meta (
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

约 10-15 个节日（春节、端午、中秋、元宵、七夕、中元、重阳、寒食、腊八 等）。

### 3.6 SQLite 调优

- `PRAGMA journal_mode=WAL`
- `PRAGMA synchronous=NORMAL`
- `PRAGMA cache_size=20000`
- 启动时预加载 `days` 全集到内存 Map

### 3.7 数据规模

| 实体 | 单年行数 | 容量估算 |
|---|---|---|
| `days` | 365 | < 50KB |
| `almanac` | 365 | < 200KB |
| `horoscope` | 365 × 12 = 4380 | < 1MB |
| `zodiac_signs` | 12 | < 1KB |
| `holidays_meta` | 15 | < 10KB |

10 年 < 15MB，SQLite 毫秒级查询。

## 4. 数据采集与生成

### 4.1 信源

**主源**：国务院办公厅（www.gov.cn）

- 节假日调休通知
- 路径模式：`/zhengce/content/{YYYY-MM}/content_{id}.htm`
- 仅采集官方公开通知，附 `source_url`

**兜底**：规则引擎

- 农历转换（春节、端午、中秋）
- 固定日期（元旦、劳动节、国庆）
- 输出 `source: 'computed'`

### 4.2 采集器模块

```
packages/data-ingest/src/
├─ sources/
│  ├─ govCn.ts             # 抓取 + 解析 gov.cn 通知
│  ├─ lunar.ts             # 农历/干支转换
│  ├─ almanacGenerator.ts  # 黄历规则引擎
│  └─ horoscopeGenerator.ts # 星座模板引擎
├─ parsers/
│  ├─ holidayNotice.ts     # 解析"X月X日至X日放假调休"句式
│  └─ holidayTable.ts      # 解析 HTML 表格
├─ validators/
│  └─ daysValidator.ts     # 校验 days 行
├─ persist.ts              # 写 SQLite
└─ index.ts                # CLI 入口
```

### 4.3 解析规则

```ts
const PATTERNS = [
  /(\d+)月(\d+)日至(\d+)月(\d+)日.*?放假/,
  /(\d+)月(\d+)日（[一-龥]）.*?上班/,
  /(\d+)月(\d+)日.*?调休/,
];
```

### 4.4 任务调度

所有 cron 时区为 `Asia/Shanghai`（容器 `TZ=Asia/Shanghai`）。

| 时间 | 命令 | 任务 |
|---|---|---|
| 12 月 31 日 00:00 | `node dist/index.js --regenerate --years Y+1 Y+2` | 生成 T+1, T+2 |
| 每日 04:00 | `node dist/sources/govCn.js --poll` | 检测 gov.cn 新公告，覆盖 computed |
| 每周一 04:00 | `node dist/index.js --validate` | 校验数据完整性 |

- **任务锁**：`/tmp/data-ingest.lock` 文件锁防重复
- **写入幂等**：`INSERT OR REPLACE`；同日多次写入最终一致
- **超限告警**：写入失败或约束违例 → 邮件/日志
- **保留策略**：历史年份不主动删除（如 2024 年），但 UI 优先展示当前 2 年
- **生成与覆盖**：`generated_at` 字段追踪；`source: 'official'` 永远覆盖 `source: 'computed'`

### 4.5 采集策略

- 限流：每次请求间隔 3s；UA 标识 `HolidaySite/1.0 (+contact)`
- 重试：3 次，指数退避
- 缓存：HTTP 304 优先
- 失败兜底：`data/snapshots/{year}.json`（人工 backup）
- 法律：仅采集官方公开通知；附 source URL

### 4.6 准确性

- 官方通知 `source: 'official'` 优先覆盖 `source: 'computed'`
- 写入前校验：调休日配对合法、年份范围、节日名在白名单内

### 4.7 生成流水线

```
cron 触发 ingest
   ├─ 检测年份是否存在 → 跳过
   ├─ govCn 抓取 → 解析 → 校验
   ├─ 缺失年份 → 规则引擎补全
   ├─ 生成 almanac（按日）
   ├─ 生成 horoscope（按日 × 12）
   └─ 写入 SQLite
```

## 5. API 端点

**基址**：同源部署，所有 API 响应通过 Nginx 路由 `/api/v1/*` 转发到 Fastify 4000 端口。前端无 CORS 复杂度。

- 浏览器侧：`https://example.com/api/v1/...`
- CDN/Nginx 侧：`https://example.com/api/v1/*` → `http://127.0.0.1:4000/api/v1/*`

**响应 envelope**：`{ data, meta: { source, generated_at } }`

### 5.1 路由表

| 方法 | 路径 | 用途 | 缓存策略 |
|---|---|---|---|
| GET | `/health` | 健康检查 | no-cache |
| GET | `/days/today` | 今日信息 | `s-maxage=300, swr=3600` |
| GET | `/days` | 日列表 | `s-maxage=86400, swr=604800` |
| GET | `/almanac` | 黄历 | `s-maxage=86400, swr=604800` |
| GET | `/horoscope` | 星座 | `s-maxage=3600, swr=86400` |
| GET | `/holidays/meta/:id` | 节日文化 | `s-maxage=604800, swr=2592000` |
| POST | `/pay/calculate` | 薪酬计算 | no-cache |

### 5.2 关键响应示例

**GET /days/today**
```json
{
  "data": {
    "date": "2026-08-10",
    "weekday": "Monday",
    "day_type": "rest",
    "pay_multiplier": 1,
    "holiday_name": null,
    "next_holiday": { "date": "2026-09-25", "name": "中秋节", "days_until": 46 }
  },
  "meta": { "source": "computed", "generated_at": "2026-08-10T00:00:00Z" }
}
```

**POST /pay/calculate**
```json
// request
{
  "start_date": "2026-10-01",
  "end_date": "2026-10-07",
  "base_salary": 10000,
  "salary_period": "monthly"
}

// response
{
  "data": {
    "summary": {
      "total_days": 7,
      "legal_days": 3,
      "rest_days": 4,
      "work_days": 0,
      "base_pay": 3225.81,
      "legal_holiday_pay": 9677.42,
      "rest_day_pay": 6451.61,
      "total_pay": 19354.84
    },
    "breakdown": [
      { "date": "2026-10-01", "name": "国庆节", "type": "legal", "multiplier": 3, "pay": 3225.81 }
    ],
    "rules_applied": [
      "用人单位安排加班的，应当支付不低于工资的 300% 的工资报酬（《劳动法》第 44 条）"
    ]
  }
}
```

### 5.3 薪酬计算公式

```
日薪 = base_salary / 21.75       # 月计薪天数
时薪 = 日薪 / 8

每天加班费 = 日薪 × (multiplier - 1)
总额 = Σ daily_pay
```

- 双休调休为工作日：仍按 `work` 计 1 倍
- 法定节假日加班：3 倍
- 休息日加班且不能补休：2 倍

### 5.4 缓存与性能

- 启动预加载 `days`, `zodiac_signs`, `holidays_meta` 到 Map
- `ETag` 基于 `data.generated_at`
- `Content-Encoding: br`（Brotli q=11）
- 预压缩 `.br` 文件，Nginx 直送
- 限流：@fastify/rate-limit 100 req/min/IP
- 日志：pino + daily rotate

### 5.5 错误响应

```json
{
  "error": {
    "code": "INVALID_DATE_RANGE",
    "message": "end_date must be after start_date",
    "request_id": "req_abc123"
  }
}
```

- 请求头 `X-Request-Id`
- 4xx 不缓存；5xx `Cache-Control: no-store`

## 6. 前端

### 6.1 路由

```
app/
├─ layout.tsx
├─ page.tsx                      # 首页
├─ holidays/
│  ├─ page.tsx
│  └─ [year]/page.tsx
├─ holiday/[id]/page.tsx
├─ almanac/
│  ├─ page.tsx
│  └─ [date]/page.tsx
├─ horoscope/
│  ├─ page.tsx
│  └─ [sign]/[date]/page.tsx
├─ calculator/page.tsx
└─ about/page.tsx
```

### 6.2 渲染策略

| 页面 | 策略 | 客户端 JS |
|---|---|---|
| `/` | ISR 1h | < 5KB |
| `/holidays/[year]` | SSG | < 3KB |
| `/holiday/[id]` | SSG | < 2KB |
| `/almanac/[date]` | SSG + 客户端切换 | < 15KB |
| `/horoscope/[sign]` | SSG + 客户端切换 | < 15KB |
| `/calculator` | CSR 表单 | < 30KB |

**Lighthouse 目标**：Performance ≥ 95，FCP < 0.8s，TTI < 1.5s

### 6.3 组件

```
components/
├─ layout/         Header, Footer, ThemeToggle
├─ home/           TodaySnapshot, TodayAlmanac, TodayHoroscope, UpcomingHolidays
├─ calendar/       YearCalendar, MonthGrid, DayCell
├─ almanac/        AlmanacPanel, YiJiList, DirectionCompass, PengzuCard
├─ horoscope/      ZodiacPicker, ScoreBar, HoroscopeCard
├─ calc/           PayCalculatorForm, PayBreakdown
└─ ui/             Card, Tabs, DatePicker, Badge
```

每个组件 ≤ 200 行，单一职责，依靠 URL/Server 状态而非全局 store。

### 6.4 字体

- 中文：系统字体栈（PingFang / 微软雅黑 / 思源黑体 fallback）
- 数字：等宽字体
- `next/font/local` 自托管思源黑体子集（避免 Google Fonts 国内访问问题）

### 6.5 国际化

- MVP 仅简体中文
- 字符串集中在 `messages/zh-CN.json`
- 路由保留 `app/[locale]/` 命名空间，未来可扩展

## 7. 性能策略

### 7.1 构建

- `output: 'standalone'` → Docker 镜像 < 80MB
- Webpack 分包：framework / commons / pages
- 全部 icon SVG 内联
- Tailwind PurgeCSS → CSS < 20KB

### 7.2 缓存层级

```
Browser  ETag + service worker（可选）
   ↓ miss
CDN      Brotli + HTTP/3 + immutable
   ↓ miss
Nginx    proxy_cache + 1d TTL
   ↓ miss
Fastify  In-memory LRU（128 entries）
   ↓ miss
SQLite   WAL + cache_size=20000
```

### 7.3 静态资源

- `/_next/static/`：`expires 1y; immutable`
- `/data/`：`expires 1y; immutable`
- API：`proxy_cache_valid 200 1h; 404 1m`

### 7.4 监控

- `web-vitals` 上报到自建 endpoint（无三方）
- `/api/v1/health` 包含 SQLite ping + 查询性能

## 8. 部署

### 8.1 目标

- 服务器：1× 2 vCPU 4GB（最小），可扩展 2×4
- OS：Ubuntu 22.04 LTS
- 容器：Docker + docker-compose
- 反向代理：Nginx

### 8.2 docker-compose

```yaml
services:
  web:
    image: holiday-web:latest
    ports: ["127.0.0.1:3000:3000"]
    restart: unless-stopped

  api:
    image: holiday-api:latest
    ports: ["127.0.0.1:4000:4000"]
    volumes: ["./data:/app/data"]
    restart: unless-stopped

  cron:
    image: holiday-data-ingest:latest
    volumes: ["./data:/app/data"]
    entrypoint: ["node", "dist/index.js"]
```

### 8.3 Nginx 关键配置

```nginx
location /_next/static/ { expires 1y; add_header Cache-Control "public, immutable"; }
location /data/        { expires 1y; add_header Cache-Control "public, immutable"; }

location /api/v1/ {
  proxy_pass http://127.0.0.1:4000;
  proxy_cache api_cache;
  proxy_cache_valid 200 1h;
  proxy_cache_valid 404 1m;
  brotli on; brotli_types application/json;
}

location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Connection "";
}
```

### 8.4 备份

- 每日 `sqlite3 .backup` → `/backup/YYYY-MM-DD.db`
- 保留 30 天
- 公告归档永久保留

### 8.5 CI/CD

- GitHub Actions → 构建 → 推送镜像 → SSH 部署
- 蓝绿部署，Nginx upstream 切换

## 9. 测试策略

| 层 | 工具 | 覆盖率 |
|---|---|---|
| 单元（data-ingest） | Vitest | 90% |
| 单元（api） | Vitest | 85% |
| 组件 | Testing Library | 70% |
| 端到端 | Playwright | 关键路径 |

### 9.1 关键测试用例

```ts
// 薪酬计算
test('国庆节 3 倍工资', ...)
test('周末调休为 2 倍', ...)
test('月计薪天数 = 21.75', ...)
test('跨年范围边界', ...)

// 黄历
test('农历 2026 春节', ...)
test('干支日柱', ...)

// 节假日
test('解析 "10月1日至7日放假调休"', ...)
test('调休配对闭合', ...)

// API
test('GET /days?year=2026 returns 365 days')
test('Cache-Control on /almanac')
test('ETag 304 on /days/today')
```

每个功能先写测试（**TDD**）。

## 10. 风险与开放问题

| 风险 | 缓解 |
|---|---|
| gov.cn 公告页结构变动 | 解析器解耦 + 单测覆盖 + 手动快照兜底 |
| 农历算法 bug | 成熟库 + 自测试 |
| 调休表配对错误 | 校验器强制 `n 个假期 ≤ n 个补班` |
| 黄历数据争议 | 标注"参考"，法务 disclaimer |
| 星座运势被投诉"迷信" | 标注"娱乐参考"，不作为决策依据 |
| 国内访问慢 | 自建 + CDN（Cloudflare 中国合作节点 / 阿里云） |
| 数据库锁 | WAL + 单写多读 + 写入队列 |

### 10.1 开放问题（开工前需确认）

1. **域名 / 备案主体**：是否已确定备案主体？
2. **CDN 选型**：Cloudflare / 阿里云 / 又拍 / 七牛？
3. **服务器位置**：国内（需备案） vs 香港 / 海外
4. **黄历内容池**：是否需要审核每条宜/忌的"价值观"
5. **星座数据**：完全模板生成 vs 人工审核一次后模板

## 11. 里程碑（参考）

| 阶段 | 内容 | 估时 |
|---|---|---|
| M0 | 仓库结构 + 数据库 schema + 基础 cron | 1 周 |
| M1 | 数据采集：gov.cn parser + 农历 + 节假日表 | 1 周 |
| M2 | 黄历 + 星座生成器 + 写入 | 1 周 |
| M3 | Fastify API + 测试 | 1 周 |
| M4 | Next.js 前端骨架 + 首页 | 1 周 |
| M5 | 黄历 / 星座 / 节假日页面 | 1.5 周 |
| M6 | 薪酬计算器 + 端到端测试 | 1 周 |
| M7 | 部署 + CDN + 监控 | 1 周 |

**总计**：约 8-9 周

## 12. 一句话总结

自部署的中国节假日主题网站：Fastify + SQLite + Next.js App Router，结合自托管数据采集（gov.cn + 规则引擎）和 CDN 边缘缓存，提供高性能的节假日、黄历、星座、薪酬计算查询服务。
