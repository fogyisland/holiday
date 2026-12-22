# 全站加固与运维基线收口总结

- **日期**：2026-12-22（汇总 2026-12-21 ～ 2026-12-22 两轮改动）
- **工作目录**：`D:\ToolDevelop\holiday`
- **涉及包**：`@holiday/shared`、`@holiday/db`、`@holiday/data-ingest`、`@holiday/api`、`@holiday/web`
- **对应提交**：`eb1e194`（P0 与后台补齐）、`871a698`（运维基线与 CI），以及本轮追加的打包同步脚本与部署包

---

## 一、全站加固（`eb1e194`）

来自「质量门禁 + 四层运行期扫描」的全面体检，门禁全绿但仍暴露的 8 个 P0 全部修复：

1. **换端口部署取数页 404**：API 基址改为运行期从 `API_BASE_URL / PORT / HOST` 推导（`apps/web/src/lib/apiBase.ts`），不再构建期内联。
2. **`/mcp` 与页面共用限流桶**：`/mcp` 独立分桶（60/分），Token 门禁默认开启。
3. **排班页换月法定假日不刷新**：前端请求补上 `month=`，换月即重新拉取。
4. **同步 scrypt 阻塞事件循环**：改异步 scrypt + 并发闸门 + 排队上限，高峰健康检查延迟从 1218ms 降至 6ms。
5. **`/system/test-db` 内网扫描器**：只连已配置数据库，错误不回显，限流 3/分。
6. **无 `setErrorHandler` 内部错误外泄**：5xx 统一固定文案 + `requestId`，详情只记日志。
7. **代理白名单放大为开放代理**：完整域名精确匹配 + 固定已校验 IP 的裸套接字直连，堵住 DNS rebinding；修复同源 XSS。
8. **缺少错误边界 / 404 / 加载态**：新增 `error.tsx`、`global-error.tsx`、`not-found.tsx` 与分段 `loading.tsx`，取数失败改为显式降级面板。

P1 运维与后台：改密码/吊销会话接口、`.env` 原子写与 dotenv 语义解析、会话令牌哈希存储、`TRUST_PROXY`、CORS 默认关闭跨域、排课排班 CPU/额度限制、初始化门禁优化；后台补齐用户/会话/系统信息/操作日志/系统设置等模块；OpenAPI 补全并新增一致性与路由的双向测试。

---

## 二、运维 / 安全基线（`871a698`）

按约定顺序落地，**代理相关项（内网地址判定、最终 URL 回显）按「内网不需要代理」跳过**：

| # | 项 | 实现 |
|---|---|---|
| 2 | 健康就绪探针 | `/api/v1/health` 只做存活（不碰库）；新增 `/api/v1/health/ready` 查询数据库，2s 超时或失败返回 503 |
| 3 | 优雅停机 | `SIGTERM` / `SIGINT` → `app.close()`（在途请求收尾、关库、清定时器）→ `exit(0)`；10s 超时强制退出，重复信号幂等 |
| 4 | 安全响应头 | API 与站点页面统一带 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、CSP；HTTPS 时加 HSTS；站点页面直接写 `reply.raw` |
| 5 | 记录配额 | `input` / `result` 单字段 ≤ 32KB；每用户最多 200 条，超出返回 409 `RECORD_LIMIT_REACHED` |
| 6 | 密码策略 + 登录退避 | 初始化 / 注册 / 改密码统一至少 8 位（前端表单同步）；同一登录名 15 分钟内连续失败 5 次起退避（1min 起翻倍、上限 15min，429 + `Retry-After`），成功清零 |
| 10 | 补齐 ESLint | `apps/api`、`packages/shared`、`packages/db`、`packages/data-ingest` 从 `echo "no lint"` 换成真实 ESLint（推荐规则 + `no-explicit-any` + `no-unused-vars`），并修复 13 处存量问题 |
| 11 | CI | 新增 `.github/workflows/ci.yml`：push / PR 自动跑 `npm ci → build → lint → typecheck → test`（Node 22） |

同步更新了 OpenAPI `/health/ready`、文档页端点清单与 README。

---

## 三、部署包同步（本轮）

- 新增 `scripts/sync-up.mjs` 与根脚本 `npm run sync:up`：
  1. 本地依次执行 `build → lint → typecheck → test` 质量门禁，任一步失败即中止，不生成部署包；
  2. 通过后清空并重建 `up/holiday/`，复制源码树（tracked + 未忽略的新文件，排除 `up/`、`.claude/`、`.github/`、`docs/`、`node_modules`、`dist`、`.next`、`.env` 等）；
  3. 输出同步时间、文件数与体积。
- `up/holiday/` 作为本地部署目录已加入 `.gitignore`（不进版本库）；服务器端只需在部署目录执行 `npm ci && npm run build && npm run start`。
- 部署包已生成：**321 个文件，约 2.0 MB**（`up/holiday/`，2026-12-22 09:20:33 本地时间）。

---

## 四、最终验证

### 质量门禁（本地全量，打包前执行）

- `npm run build`：通过（Next 编译成功）
- `npm run lint`：通过（5 个 workspace 全量真 ESLint，0 warning / 0 error）
- `npm run typecheck`：通过
- `npm test`：**714 项全部通过**
  - `@holiday/api` 195（含新增健康探针 / 优雅停机 / 安全头 / 记录配额 / 密码策略 / 登录退避回归）
  - `@holiday/web` 325
  - `@holiday/data-ingest` 40
  - `@holiday/db` 17
  - `@holiday/shared` 137

### 运行期巡检（全新初始化实例，最新构建）

- 全站 36 个页面 + 37 个 API/MCP 端点巡检：无任何 5xx / 异常错误
- `/api/v1/health` 200；`/api/v1/health/ready` 200 `{"status":"ready","database":"ok","latencyMs":1,...}`
- API 与站点页面均带齐安全响应头（CSP、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`）
- 带 CSP 的站点页面正常渲染（`/calendar/2026` 等取数页返回完整 HTML）
- `/init` 初始化门禁、后台鉴权、MCP Token 门禁、限流均按预期工作

---

## 五、仍未做（未在本次范围内）

- `/system/status` 内部配置暴露收敛、`loadApiKeys` 冒号切分、`.env` 路径绑定 cwd
- Playwright e2e、站点页面限流响应头、用户端列表分页、`next lint` 迁移
- 代理相关内网地址判定与最终 URL 回显（按内网部署需求明确跳过）
