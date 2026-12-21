# 平台改造最终完成报告

- **日期**：2026-12-20
- **工作区**：`D:\ToolDevelop\holiday`
- **涉及包**：`@holiday/shared`、`@holiday/db`、`@holiday/api`、`@holiday/web`

---

## 一、全站 UI / UX 与页面格式修复

### 1. 功能与交互 Bug 修复
- **万年历 1–9 月链接 404**：新增 `monthPath(year, month)`（补零两位月份），修复：
  - `apps/web/src/lib/calendar.ts`
  - `apps/web/src/components/calendar/perpetual/CalendarToolbar.tsx`
  - `apps/web/src/components/calendar/perpetual/CalendarYearGrid.tsx`
  - `apps/web/src/app/calendar/[year]/page.tsx`
- **选科推荐新增考试场次输入丢失**：预分配 6 列并补全 `setCell` 边界保护；替换无 `key` 片段为带 `key` 的 `<Fragment>`；输入框增加 `min-w-[4rem]`（`apps/web/src/components/subjects/SubjectSelector.tsx`）。
- **表格导入器首次上传无法自动匹配表头**：提取纯函数 `computeAutoMapping(header, fields)` 直接基于新解析表头计算映射（`apps/web/src/components/import/SpreadsheetImporter.tsx`）。
- **排班/排课删除后新增 ID 冲突**：改为按现有最大数字后缀 `+ 1` 生成唯一 ID（`ShiftScheduler.tsx`、`TimetableBuilder.tsx`）。
- **API 端点清单重复项**：移除 `ENDPOINTS` 中重复的 `/subjects/recommend`、`/subjects/requirements`、`/bazi`（`apps/web/src/lib/commerce.ts`）。

### 2. 排版、响应式与可访问性
- **头部导航重排与显式入口**：拆分为双层结构；将 `申请/用户中心`（`/dashboard`）、`后台管理`（`/admin`）、`登录`（`/login`）置于顶栏右上角按钮区，与「获取 API Key」并列（`apps/web/src/components/layout/Header.tsx`）。
- **原始 Markdown 漏渲染**：`apps/web/src/app/subjects/page.tsx` 将字面量 `**专业覆盖率**`、`**学科优势**` 改为 `<strong>`。
- **响应式表格溢出**：修复 `ApiShowcase.tsx`（改为 `max-h-[32rem] overflow-auto` + 固定表头）与 `api-docs/page.tsx` 限流表（`overflow-x-auto`）。
- **过时文案清理**：更新 `page.tsx`、`solutions/page.tsx`、`contact/page.tsx`、`legal/terms/page.tsx`、`commerce.ts`。
- **键盘焦点与留白统一**：补齐 `CalendarDayCell.tsx`、`LaohuangliMonthStrip.tsx`、`CalendarYearGrid.tsx` 的 `FOCUS_RING`；统一全站页面垂直间距 `py-8`；增强 `globals.css` 平滑滚动与抗锯齿。

---

## 二、认证、后台管理、MCP / Token 审批制与初始化（`/init`）

### 1. 数据库表结构（SQLite + MySQL 双份 DDL）
- 新增 6 张核心管理表：`users`、`sessions`、`token_applications`、`api_tokens`、`system_settings`、`audit_logs`。
- SQLite：`packages/db/src/schema.sql`、`packages/db/src/queries.ts`
- MySQL 8+ 全量建表脚本：`packages/db/src/schema.mysql.sql`（12 张表，`InnoDB` / `utf8mb4_unicode_ci`）
- `mysql2` 异步驱动封装：`packages/db/src/mysql.ts`（动态导入 `mysql2/promise`，提供 `createMysqlPool`、`runMysqlMigrations`、`testMysqlConnection`、`createMysqlQueries`）
- 共享类型定义：`packages/shared/src/types.ts`

### 2. 后端 API 与安全鉴权（`apps/api`）
- 加密与会话工具：`apps/api/src/lib/security.ts`（`scrypt` 加盐密码哈希、SHA-256 Token 哈希、`HttpOnly` + `SameSite=Lax` Cookie）。
- 鉴权升级：`apps/api/src/lib/auth.ts`（支持管理员会话 Cookie 与 `API_KEYS` 环境变量兼容；支持 DB Token 校验）。
- 认证与初始化路由：`apps/api/src/routes/auth.ts`
  - `GET /api/v1/system/status`
  - `POST /api/v1/system/test-db`（MySQL 连通性测试 + 可选自动建表）
  - `POST /api/v1/system/init`（仅首次未初始化时创建管理员并写入系统设置）
  - `POST /api/v1/auth/register`、`POST /api/v1/auth/login`、`POST /api/v1/auth/logout`、`GET /api/v1/auth/me`
- 用户自助路由：`apps/api/src/routes/tokens.ts`（`/api/v1/me/applications`、`/api/v1/me/tokens`、`/api/v1/me/tokens/:id/revoke`）。
- 后台管理路由：`apps/api/src/routes/admin.ts`（总览、用户启停/角色、MCP/API 审批并一次性签发明文 Token、Token 吊销、系统设置实时写库、审计日志、既有数据抓取/导入/线索接口）。
- MCP Token 门禁：`apps/api/src/lib/mcp.ts`（依据 `system_settings.requireTokenForMcp` 动态拦截/放行）。
- 同源代理 Cookie 透传：`apps/web/src/app/api/v1/[...path]/route.ts`。

### 3. 前端界面（`apps/web`）
- 公共工具保留匿名访问；管理中心 `/admin` 强制管理员登录后方可进入（未初始化时引导前往 `/init`）。
- 新增独立页面：
  - `/init`：`apps/web/src/app/init/page.tsx` + `SystemInitForm.tsx`（含 MySQL 连接配置、自动建表选项与「测试 MySQL 连接」按钮）
  - `/login`：`apps/web/src/app/login/page.tsx` + `LoginForm.tsx`
  - `/register`：`apps/web/src/app/register/page.tsx` + `RegisterForm.tsx`
  - `/dashboard`：`apps/web/src/app/dashboard/page.tsx` + `UserDashboard.tsx`
  - `/admin`：`apps/web/src/app/admin/page.tsx` + `AdminConsole.tsx`（数据抓取设置已收拢至后台）
- 旧 `/scraping` 重定向至 `/admin`。
- 前端界面全部残留 SQLite 文案已统一替换为 MySQL 模式（含后台顶部 `数据库：MySQL` 标识）。

---

## 三、薪酬计算器交互增强

- `apps/web/src/components/calculator/PayForm.tsx`：
  - 选择开始/结束日期后，自动拉取 `/api/v1/days?from=...&to=...`（离线时按工作日/周末兜底）列出区间内全部日期，标注星期、假期类型、节日名称与工资倍数。
  - 默认全部勾选上班，支持手动逐日取消及「全选 / 仅节假日/休息日 / 全不选」快捷操作。
  - 结果卡片与明细表实时按勾选日期过滤并重算总工资及天数汇总。

---

## 四、退休金计算联网核对与修复

依据《国务院关于完善企业职工基本养老保险制度的决定》（国发〔2005〕38 号）及 2025 年渐进式延迟退休政策，修复 `packages/shared/src/pension.ts` 中 3 处误差：

1. **计发月数表（`RETIREMENT_MONTHS`）修正 6 处错误**：
   - 46 岁：`213 → 212`
   - 47 岁：`210 → 207`
   - 48 岁：`207 → 204`
   - 49 岁：`204 → 199`
   - 68 岁：`74 → 75`
   - 69 岁：`63 → 65`
2. **个人账户复利公式（`accountBalance`）升级**：
   - 由近似式 `annual * N * (1 + r)^(N/2)` 改为标准年金终值复利公式（含年中缴存近似）：`annual * ((1 + r)^N - 1) / r * (1 + r / 2)`（`r <= 0` 时退化为本金之和）。
3. **过渡性养老金指数化工资兜底修正**：
   - 未传 `indexedWage` 时，由 `input.contributionBase` 改为 `input.wageBase * input.contributionIndex`。

---

## 五、测试与验证汇总

- `@holiday/shared`：构建通过；`test/pension.test.ts` **26 / 26** 通过
- `@holiday/db`：构建通过；全部单元测试 **4 / 4** 通过
- `@holiday/api`：构建通过；含端到端审批流集成测试 `test/auth-admin-flow.test.ts` 与 `test/pension.test.ts` **6 / 6** 均通过
- `@holiday/web`：
  - `tsc --noEmit`：0 错误
  - `next lint`：无 ESLint 警告或错误
  - `vitest run`：24 个测试文件，**308 项**测试通过（含新增 `monthPath`、端点去重、代理 Cookie、主题对比度、薪酬日期勾选与退休金测试）

---

## 六、部署与后续待办

1. **联网安装 MySQL 驱动**：
   ```bash
   npm install mysql2 --workspace @holiday/db
   ```
2. **配置 MySQL 连接环境变量**：
   ```env
   MYSQL_URL=mysql://user:password@host:3306/holiday
   # 或使用独立字段：MYSQL_HOST / MYSQL_PORT / MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE
   ```
3. **完成系统初始化**：启动服务后访问 `/init`，点击「测试 MySQL 连接」（可勾选自动执行 `schema.mysql.sql` 建表），创建首个管理员账号。
4. **运行时全量切换异步 MySQL**：目前 `apps/api/src/routes/*` 默认仍调用同步 SQLite `getDb()`，提供可用 MySQL 实例后可统一迁移至 `createMysqlQueries` 并执行生产 `next build` 与浏览器端联调。
