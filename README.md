# 节假日数据服务

中国法定节假日、万年历（农历 / 干支 / 生肖 / 节气）、黄历、星座与薪酬计算 ——
**免费开源**，自部署版，同时以 REST API 对外提供。

- spec: `docs/superpowers/specs/2026-08-10-china-holiday-site-design.md`
- 新增设计: `docs/superpowers/specs/2026-12-20-business-site-and-perpetual-calendar.md`
- 许可：MIT（见 `LICENSE`）

**没有付费墙**：工具随便用，数据类 API 端点匿名可调、不限注册。
API Key 不是购买凭证，只用于提高限流与读取后台数据。

## 目录结构

```
apps/
├─ web/          # Next.js 15 App Router（站点 + 免费工具）
└─ api/          # Fastify 5（对外唯一入口 :3856，内嵌站点渲染）
packages/
├─ shared/       # 共享类型 + 农历/干支/节气换算 + 法定节假日规则引擎 + 养老金计算
├─ db/           # SQLite schema 与查询封装
└─ data-ingest/  # 数据采集与生成（gov.cn 公告检索与解析 + 农历/黄历/星座生成）
data/            # 运行时数据库与快照
```

## 开发

```bash
npm install
npm run build     # shared → db → 其余 workspace，顺序有依赖
npm test
npm run dev       # web :3856 + api :3856
```

## 端口：只有一个 3856

端口的**唯一真相源**是仓库根 `package.json` 的 `config.port`：

```json
"config": { "port": 3856 }
```

API 默认端口、Next 的 `API_BASE_URL` / `SITE_URL`、启动脚本都从那一个数字派生，
改端口只改这一处（有测试守着，见 `apps/web/test/port.test.ts`）。

```
浏览器 ──► :3856 Fastify（单进程）
                  ├── /api/v1/*   API 虚拟目录（原生路由，零跳数，无 CORS）
                  └── /*          站点渲染（同一进程内的 Next.js）
```

- **:3856** — 对外统一入口（Fastify）。API 与站点同源，浏览器直接调
  `http://localhost:3856/api/v1/...` 即可，不需要 CORS，也不用记第二个端口。
- 站点用 Next 官方的自定义服务器用法（`next()` + `getRequestHandler()`）嵌入，
  构建方式不变（`next build`），`next dev` 调试也不受影响。

```bash
./scripts/api.sh    # 起 :3856（API + 站点，一个进程）
```

只想跑 API 时把 `WEB_APP_DIR` 置空，:3856 就只提供 API。

## 数据来源

| 数据 | 来源 | 可信度 |
|------|------|--------|
| 法定节假日、放假区段、调休补班 | 国务院办公厅公告（gov.cn，中国政府网站检索接口自动发现） | 权威 |
| 农历 / 干支 / 生肖 / 节气 | `lunar-javascript` 按需计算 | 算法确定 |
| 宜忌 / 冲煞 / 方位 | `lunar-javascript` 按需计算 | 文化参考 |
| 休息日、调休规则、薪酬倍数 | 自研规则引擎 | 推算，标 `computed` |

每条 API 响应都带 `meta.source`（`official` / `computed`），如实说明这批数据是
**公告原文**还是**规则推算**。

> 采集器会自己去 gov.cn 检索当年的公告。拿不到公告时（未发布或断网）自动退回
> 规则引擎推算，并把该年标记为 `computed`——不会把推算值伪装成官方数据。

## 站点

| 路由 | 说明 |
|------|------|
| `/` | 首页（能力矩阵、API 展示、开源说明、FAQ） |
| `/calendar`、`/calendar/[year]`、`/calendar/[year]/[month]` | 万年历，1900–2100 |
| `/holidays`、`/almanac`、`/horoscope`、`/calculator` | 法定节假日 / 老黄历 / 星座 / 薪酬计算 |
| `/pension` | 退休金测算（基本养老金 + 法定退休年龄） |
| `/subjects` | 高中选科推荐（专业覆盖率 + 学科优势 + 八卦选科） |
| `/schedule` | 人事排班（月度排班表生成，支持 Excel/CSV 导入名单） |
| `/timetable` | 排课系统（学期课表生成，支持 Excel/CSV 导入班级与教师） |
| `/settings` | 假日数据设置（刷新 / 灌入公告原文） |
| `/admin` | 后台管理（见下） |
| `/open-source`、`/solutions`、`/api-docs`、`/contact` | 开源与免费 / 解决方案 / API 文档 / 获取 Key |
| `/legal/terms`、`/legal/privacy` | 使用条款 / 隐私政策 |

### 后台管理（`/admin`）

需要管理员登录。后台采用独立管理界面（不渲染前台 Header / Footer），按平台标配分了 12 个模块：

| 模块 | 能做什么 |
|------|----------|
| 总览 | 用户数 / 待审批申请 / 有效 Token / 线索 / 假日年份覆盖 |
| MCP / API 审批 | 批准或驳回 Token 申请，批准时签发 Token（明文只显示一次） |
| Token 管理 | 查看已签发 Token、吊销 |
| 用户管理 | 搜索/筛选/分页、启用禁用、角色调整、**重置密码**、**强制下线** |
| 会话管理 | 查看活跃会话、强制单个或全部下线、清理过期会话 |
| 数据抓取设置 | 假日数据来源、从 gov.cn 刷新、灌入公告原文 |
| 社平/计发基数 | 全国 31 省/市计发基数与过渡系数维护 |
| 系统设置 | 站点名称/简介、页脚备案、维护模式与公告、限流、注册与 MCP 开关、默认年份、代理白名单 |
| 环境配置 | 按 `.env.example` 模板管理根目录 `.env`（数据库/端口/安全配置），保存自动备份 `.env.bak`，重启生效 |
| 咨询线索 | 读取访客留的咨询与联系方式 |
| 操作日志 | 按动作/操作人/时间段筛选、分页、导出 CSV |
| 系统信息 | 版本、运行时长、内存、数据库后端、当前生效的限流与开关 |

> 每个模块有**独立的错误边界**：某个模块出问题不会把整个后台变成错误页，
> 切到别的模块仍能继续干活。
> 后台接口需要 API Key 或管理员会话；未配置 `API_KEYS` 时这些端点整体关闭。

## API

基址：`/api/v1`（**站点同源路径**，由 :3856 的 Fastify 原生提供；无需 CORS）。

**响应信封**：成功 `{ data, meta: { source, generatedAt } }`；失败
`{ error: { code, message, requestId } }`。所有响应带 `ETag` 与 `Cache-Control`，
支持 `If-None-Match` 条件请求（命中即 304）。

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| GET | `/health` | 公开 | 存活探针（不访问数据库） |
| GET | `/health/ready` | 公开 | 就绪探针（查询数据库；不可用时 503） |
| GET | `/days/today` | 公开 | 今日信息与下一个法定节假日 |
| GET | `/days` | 公开 | 按年或按区间取每日条目 |
| GET | `/holidays` | 公开 | 某年的法定假期区段清单 |
| GET | `/holidays/meta` | 公开 | 传统节日元数据清单 |
| GET | `/almanac` | 公开 | 黄历（宜忌、冲煞、干支） |
| GET | `/horoscope` | 公开 | 每日星座运势 |
| GET | `/zodiac-signs` | 公开 | 十二星座静态元数据 |
| GET | `/calendar` | 公开 | 万年历视图（按月或按年） |
| GET | `/calendar/day` | 公开 | 万年历单日详情（含完整黄历） |
| GET | `/lunar` | 公开 | 纯农历信息，可批量 |
| GET | `/solar-terms` | 公开 | 某公历年的 24 个节气 |
| GET | `/export/calendar` | 公开 | 批量导出万年历数据（单次 ≤ 366 天） |
| POST | `/pay/calculate` | 公开 | 加班工资估算 |
| GET | `/pension/statutory` | 公开 | 法定退休年龄（含延迟月数） |
| POST | `/pension/calculate` | 公开 | 基本养老金测算 |
| GET | `/pension/regions` | 公开 | 各地区计发基数与过渡系数 |
| POST | `/schedule/month` | 公开 | 月度排班（限流 10/分） |
| GET | `/schedule/sample` | 公开 | 排班示例名单（`?month=YYYY-MM` 取该月假日） |
| POST | `/timetable/generate` | 公开 | 学期排课（限流 5/分） |
| GET | `/timetable/curriculum` | 公开 | 课程目录与周课时参考 |
| POST | `/leads` | 公开 | 反馈与咨询提交 |
| POST | `/subjects/recommend` | 公开 | 高中选科推荐 |
| GET | `/subjects/requirements` | 公开 | 专业大类与选科要求对照表 |
| GET | `/bazi` | 公开 | 四柱八字（文化娱乐参考） |
| GET | `/system/status` | 公开 | 是否已初始化、站点设置、限流数值 |
| POST | `/auth/register` | 公开 | 注册普通用户（公开注册开启时） |
| POST | `/auth/login` | 公开 | 登录（下发会话 Cookie） |
| POST | `/auth/logout` | 公开 | 登出 |
| GET | `/auth/me` | 会话 | 当前登录用户 |
| POST | `/auth/password` | 会话 | 修改自己的密码（改完吊销全部会话） |
| GET、POST | `/me/applications` | 会话 | 我的 Token 申请 / 提交申请 |
| GET | `/me/tokens` | 会话 | 我的 Token |
| POST | `/me/tokens/{id}/revoke` | 会话 | 吊销我的 Token |
| GET、POST | `/me/records` | 会话 | 我的测算记录 / 保存记录 |
| DELETE | `/me/records/{id}` | 会话 | 删除测算记录 |
| GET | `/proxy` | **需 Key** | 全站代理（供境外部署的采集器抓取白名单域名） |
| GET | `/proxy/hosts` | **需 Key** | 当前生效的代理白名单 |
| GET | `/admin/leads` | **需 Key** | 读取咨询线索 |
| GET | `/admin/overview` | **需 Key** | 后台总览 |
| GET | `/admin/applications` | **需 Key** | Token 申请列表 |
| POST | `/admin/applications/{id}/review` | **需 Key** | 审批 Token 申请 |
| GET | `/admin/audit-logs` | **需 Key** | 操作日志（支持动作/操作人/时间段筛选与分页） |
| GET、POST | `/admin/settings` | **需 Key** | 读取 / 修改系统设置 |
| GET | `/admin/tokens` | **需 Key** | Token 列表 |
| POST | `/admin/tokens/{id}/revoke` | **需 Key** | 吊销 Token |
| GET | `/admin/users` | **需 Key** | 用户列表（支持搜索/筛选/分页） |
| POST | `/admin/users/{id}/status` | **需 Key** | 启用 / 禁用用户 |
| POST | `/admin/users/{id}/role` | **需 Key** | 设置用户角色 |
| POST | `/admin/users/{id}/password` | **需 Key** | 重置用户密码（并吊销其会话） |
| POST | `/admin/users/{id}/sessions/revoke` | **需 Key** | 吊销用户的全部会话 |
| GET | `/admin/sessions` | **需 Key** | 活跃会话列表 |
| POST | `/admin/sessions/revoke` | **需 Key** | 强制单个/全部会话下线 |
| POST | `/admin/system/purge-sessions` | **需 Key** | 清理过期会话 |
| GET | `/admin/system-info` | **需 Key** | 系统信息（版本/内存/限流/开关，不含密钥） |
| GET | `/admin/holiday-status` | **需 Key** | 假日数据来源状态 |
| POST | `/admin/holiday-refresh` | **需 Key** | 从 gov.cn 刷新某年假日 |
| POST | `/admin/holiday-import` | **需 Key** | 灌入公告原文 |
| POST | `/admin/pension-bases` | **需 Key** | 维护地区计发基数 |
| POST | `/admin/pension-bases/import-text` | **需 Key** | 批量导入地区计发基数 |
| POST | `/system/init` | 公开 | 系统初始化（仅未初始化时可用） |
| POST | `/system/test-db` | 公开 | 数据库连通性测试（仅未初始化时可用，只连已配置的库） |
| GET | `/openapi.json` | 公开 | OpenAPI 3.1 描述 |

> 完整描述见 `GET /api/v1/openapi.json`。该文档与真实路由由
> `apps/api/test/openapi-consistency.test.ts` 对齐：文档里不会出现不存在的端点，
> 真实路由也不会悄悄漏掉。

### MCP（给 AI 工具用）

端点 **`/mcp`**（Model Context Protocol，Streamable HTTP，无状态模式）。
暴露 **18 个只读工具**与 2 个资源：今日信息、假期清单、万年历（年/月/单日）、
农历换算、节气、黄历、星座、加班工资、养老金、法定退休年龄、排班、排课、
端点清单、OpenAPI、课程目录、假日来源状态、公告解析。

客户端配置：

```json
{
  "mcpServers": {
    "holiday": { "url": "https://your-domain/mcp" }
  }
}
```

所有工具都只读，不会改动任何数据；写操作（假日刷新等）走 REST 接口。

**Token 门禁**：MCP 默认**要求 Token**（`requireTokenForMcp`，初始化向导里可关）。
原因是 MCP 暴露了排课 / 排班这类纯计算型工具，匿名开放等于把 CPU 摆在公网上。
关掉门禁后：

- 客户端配置不变，但请求要带上 `X-API-Key` 或 `Authorization: Bearer`；
- `/mcp` 有**独立的限流桶**（30 次/分，比普通 API 的 120 次/分更严），
  不会与站点页面共用一个桶——否则匿名用户猛刷 MCP 就能让整站 429。

需要匿名开放时，在后台设置里把 `requireTokenForMcp` 关掉即可。

### 全站代理（供境外部署使用）

`GET /api/v1/proxy?url=<编码后的地址>`：代抓白名单内的页面（默认
`www.gov.cn`、`www.moe.gov.cn` 等政府与教育域名，可用 `PROXY_ALLOW_HOSTS` 扩充），
供**位于境外**的采集服务器使用——从境外直连 gov.cn 常常很慢或被限流。

安全约束：需要 API Key；目标域名解析到内网地址一律拒绝（防 SSRF）；
单响应上限 8MB、超时 20 秒。

白名单只接受**完整域名**（如 `www.gov.cn`），**精确匹配**——
不接受通配符、IP、裸顶级域，也不做后缀匹配。
（过去的 `host.endsWith('.gov.cn')` 会放行任意 `*.gov.cn`；
白名单写入端又只校验「非空」，一条 `com` 就能把网放开。）

上游响应按**二进制流**回传（`Content-Type: application/octet-stream` +
`X-Content-Type-Options: nosniff`），不做原样反射——
反射 `text/html` 会让上游页面按本站 origin 解析，即同源 XSS。

#### 高中选科推荐

`POST /api/v1/subjects/recommend`：按各科多次考试的**分数与全省位次**推荐选科组合。

评分口径：

1. **专业覆盖率**（权重 0.65）——能报考的专业大类权重占比，依据《普通高校本科招生专业
   选考科目要求指引（试行）》：理工农医类要物理 + 化学、法学要历史、经济学类物理或历史。
2. **学科优势**（权重 0.35）——**模拟赋分**（阶梯赋分 30–100）的均值。
   不用 z 分数：各科选考群体不同，z 分数本来就不可跨科比较；赋分才是各省在用的口径。

**位次用的是全校口径**：校内考试给出的位次是「本校该科选考学生」里的排名，
换算百分位的分母是**全校人数**（不是全省）。高一各科人数一致，页面只填一个
「全校参考人数」即可（默认 1000），不用逐科填。

**其它输出**：

- `targetCoverage`——选了目标专业后的覆盖率（**目标专业会改变排序主键**）；
- `balance`——学科均衡度（各科位次是否接近）；
- `dropImpact`——边际影响：去掉某一科覆盖率掉多少；
- `assignedScore`——每科的模拟赋分。

**多次考试**默认取各次百分位的平均（`rankStrategy: 'average'`），比「挑最好一次」稳、
比「挑最近一次」抗噪；也可选 `best` / `latest`。

`GET /api/v1/subjects/requirements`：专业大类与选科要求的对照表，
数据来自 `packages/shared/src/data/major-groups.json`（带 `version` 与 `source`），
**改数据不用改代码**——教育部增补选科要求时直接改 JSON 即可。

正式赋分按省内位次折算，那是招生录取口径；这里的学科优势只做**校内横向比较**，
用来判断"选哪科相对更占优"。

`GET /api/v1/subjects/requirements`：专业大类与选科要求的对照表。

### 八卦选科（文化娱乐参考）

`GET /api/v1/bazi` 与选科推荐里的 `bazi` 参数：按出生日期时间排出四柱。

- 年柱以**立春**分界（不是元旦）、月柱以十二"节"分界、日柱用儒略日推 60 甲子、
  时柱用五鼠遁（子时从 23 点起算）；
- 五行分布按八字八个字统计，最弱的两项映射到学科倾向。

**它单独成栏展示，不参与专业覆盖率与学科优势的评分**——命理属传统文化，
只作娱乐参考。

## Excel / CSV 导入

排班的**人员名单**与排课的**班级/教师**都支持从表格导入：

- 支持 `.xlsx`（自动读第一张工作表）与 `.csv`；
- **中文 Excel 另存的 CSV 是 GBK 编码**，读取时会自动识别，不会变乱码；
- 表头按关键词自动匹配列，识别不到时可手动改列的对应关系；
- xlsx 解析**不依赖任何第三方库**（ZIP + XML 自己读，用浏览器自带的
  `DecompressionStream` 解压）——引 SheetJS/exceljs 要多几百 KB 到 1 MB，
  而这里只需要读第一张表。

排班名单表头：`姓名 | 岗位 | 每周休息 | 最多连上 | 不可上班日期`
（「每周休息」写 `日,一` 或 `周末` 都认；日期支持 `2026-10-01` / `2026/10/1` 等写法）

排课班级表头：`班级名称 | 年级 | 语文 | 数学 | 英语 | …`（科目列按课程目录自动对应）
排课教师表头：`教师姓名 | 任教学科`（任教学科用顿号或逗号分隔）

### API Key 与限流

`API_KEYS="abc123,def456"`（逗号分隔，只读请求头 `X-API-Key` 或 `Authorization: Bearer`，
不接受 query string）。未配置时 `/admin/leads` 整体关闭（403）。

| 调用方 | 频次上限 | 配额桶 |
|--------|----------|--------|
| 匿名 | 120 次/分钟 | 按来源 IP |
| 带有效 Key | 600 次/分钟 | 按 Key |
| 批量导出 | 30 次/分钟 | 按来源 IP |
| 线索表单 | 5 次/分钟 | 按来源 IP |

响应头 `X-RateLimit-Limit` / `X-RateLimit-Remaining` / `X-RateLimit-Reset` /
`X-RateLimit-Class` 给出当前额度与类别。

## 部署

### 运行（对外统一入口 :3856，单进程）

```bash
npm start               # 跨平台启动入口（等价于 api.sh，自动补齐缺失的 dist）
./scripts/api.sh        # Linux / macOS 的 bash 入口（本地 / systemd / 直接调用，无需 Docker）
```

`npm start`（`scripts/start.mjs`）会以仓库根目录为工作目录，读取根目录 `.env`，
未设置时补齐 `PORT`（取 `package.json` 的 `config.port`）、`HOST`、`LOG_LEVEL`、
`WEB_APP_DIR`、`DB_PATH` 默认值；缺少 `node_modules` 或依赖树与锁文件不一致时
会先 `npm ci`。每次构建完成后会把源码指纹写入 `apps/api/dist/.build-fingerprint`，
启动时若发现构建产物缺失，或源码指纹与当前源码不一致（例如覆盖上传了新源码但
服务器仍保留旧 `dist/`、`.next/`），会自动执行完整 `npm run build`（含站点前端），
因此不会继续提供旧页面。站点未构建时只提供 API。收到 `SIGINT` / `SIGTERM` 时会把
信号交给服务进程并等待优雅停机完成。

> 服务器上的服务必须通过 `npm start` 或 `./scripts/api.sh` 启动，才能获得自动重建能力；
> 直接运行 `node apps/api/dist/server.js` 会跳过源码指纹校验，覆盖源码后仍会运行旧构建。

Windows 下可用 `powershell -ExecutionPolicy Bypass -File scripts\start-service.ps1`
在后台隐藏启动（端口已监听时自动跳过），日志写入 `logs/service.out.log` 与
`logs/service.err.log`；把该命令放入当前用户的「启动」文件夹快捷方式即可登录自启。

环境变量（完整清单见 `.env.example`）：

| 变量 | 默认 | 说明 |
|------|------|------|
| `PORT` | `package.json` 的 `config.port`（3856） | 对外端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DB_PATH` | `data/holiday.db` | SQLite 路径（MySQL 后端不用） |
| `LOG_LEVEL` | `info` | 日志级别 |
| `API_KEYS` | 空 | 后台 / 代理用的 Key（逗号分隔）。**未配置时这些端点整体关闭** |
| `CORS_ORIGINS` | 不允许跨域 | 逗号分隔的允许来源；`*` 表示允许任意来源 |
| `PUBLIC_API_URL` | `http://localhost:<port>` | OpenAPI 里的 server 地址 |
| `WEB_APP_DIR` | `apps/web` | 站点目录；置空则只提供 API |
| `PROXY_ALLOW_HOSTS` | 政府与教育域名 | 代理白名单（完整域名，逗号分隔） |
| `SITE_URL` | `http://localhost:<port>` | **构建期**变量：sitemap / robots 的绝对地址。生产必须显式配 |
| `TRUST_PROXY` | `false` | 反代信任：`true` / 跳数 / IP 列表 |
| `COOKIE_SECURE` | 自动 | 会话 Cookie 的 `Secure` 标记；不填时按请求协议判断 |

#### 换端口要 rebuilding 吗？

**不用。** 站点在服务端取数时用的是**运行期**的 API 基址
（`apps/web/src/lib/apiBase.ts` 从 `API_BASE_URL` / `PORT` 推导），
跟着 `PORT` 一起变，所以 `PORT=8080 ./scripts/api.sh` 之后取数页照常工作。

但有两件事是**构建期**产物，改了要重新 `npm run build`：

- `SITE_URL`（sitemap.xml / robots.txt 里的绝对地址）；
- 站点的静态页面本身。

> 这一点过去是反的：`API_BASE_URL` 也被构建期内联，换端口会让
> `/calendar/2026`、`/almanac/[date]` 等**所有取数页 404**（错误信息还误导成
> 「没有这一页」）。现在 API 基址改为运行期推导，并有
> `apps/web/test/apiBase.test.ts` 与 `test/port.test.ts` 守着。

#### 反向代理

服务前面有 nginx / CDN / 云负载均衡时，配上 `TRUST_PROXY`：

```bash
TRUST_PROXY=127.0.0.1,10.0.0.0/8
```

不配的话所有请求的来源 IP 都是反代自己的地址，全站共用一个限流桶——
一个人就能让所有人 429。但**不要**无脑写 `TRUST_PROXY=true`：
那等于把 `X-Forwarded-For` 交给客户端控制，每次请求换一个 XFF 就能拿到全新桶，
限流直接失效。

### 本地打包同步（`up/holiday/`）

```bash
npm run sync:up     # 先跑 build / lint / typecheck / test 质量门禁，通过后打包到 up/holiday/
```

脚本 `scripts/sync-up.mjs` 只有在四项本地验证全部通过后才会清空并重建
`up/holiday/`（部署目录，已在 `.gitignore` 中忽略，不进版本库）。
部署包只包含源码与构建脚本，不包含 `dist/`、`.next/`、`node_modules/` 和 `.env`。

服务器覆盖上传后，在部署目录重启服务即可（`npm start` 或 `./scripts/api.sh`）：
启动脚本会通过源码指纹检测到旧构建产物并自动执行 `npm ci` / `npm run build`。
也可以手动执行 `npm ci && npm run build && npm start`。覆盖上传后必须重启进程，
仍在运行的旧进程不会自动切换页面；若浏览器缓存了旧 JS，请强刷（`Ctrl+F5`）。

站点已经通过 Next 配置为所有 HTML 页面返回
`Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`，
`/_next/static/*` 等带哈希静态资源仍保持 immutable 长缓存。若服务前面有
Nginx 等反向代理且启用了 `proxy_cache`，**必须清理一次旧的页面缓存**：
旧版本 HTML 曾带 `s-maxage=31536000`，代理会继续返回旧页面，甚至引用已经
被新构建删除的旧 chunk（表现为页面加载了旧界面或资源 404）。清理方式：

```bash
nginx -T | grep -i proxy_cache_path          # 确认代理缓存目录
rm -rf /path/to/proxy_cache/*                # 清理旧缓存（路径以实际配置为准）
nginx -t && nginx -s reload
```

也可以在 Nginx 中对 HTML/动态页面关闭代理缓存或配置按部署版本刷新；
清理后用 `curl -I -H 'Accept-Encoding: gzip, deflate, br, zstd' https://你的域名/init`
检查响应头应包含 `Cache-Control: private, no-cache, no-store`，而不是
`x-nextjs-cache: HIT` / `s-maxage=31536000`。

### 首次部署

1. `.env.example` 是唯一配置模板：`.env` 可由 `/init` 初始化完成时或后台「环境配置」按模板生成 / 更新
   （保留模板注释，已配置项取消注释，未配置项保持注释占位）。如需在启动前就指定 MySQL，
   先复制 `.env.example` 为 `.env` 并填写 `MYSQL_URL` 或 `MYSQL_HOST` 等字段；不配置则回退 SQLite；
2. `npm install && npm run build`；
3. 启动后访问 `/init` 完成四步初始化向导：
   - 第 1 页「数据库」：连接并验证数据库（MySQL 会测试连接并按 `schema.mysql.sql` 建表），
     验证通过后按 `.env.example` 模板写入 `.env` 并切换数据库；
   - 第 2 页「管理员」：创建首个管理员账号；
   - 第 3 页「网站名称」：设置站点名称；
   - 第 4 页「完整初始化」：在同一个事务中创建管理员、保存站点设置，并写入全部种子数据
     （法定节假日/调休、黄历、12 星座运势，以及星座/节日元数据/各省计发基数静态种子）；
4. 初始化完成后 `/init` 会被锁定，`.env` 写入 `is_initialized=true`（旧文件备份为 `.env.bak`）。

> 运维探针：`GET /api/v1/health` 只检查进程存活（不访问数据库）；
> `GET /api/v1/health/ready` 会真实查询数据库，不可用或超时（2s）返回 503。
> 密码统一至少 8 位；同一登录名连续失败 5 次后进入指数退避（429 + `Retry-After`）。

未初始化时，**所有页面**都会自动跳转到 `/init`（API 除外），
`/api/v1/system/init` 与 `/api/v1/system/test-db` 也只在未初始化时可用。


### 假日数据刷新

- **自动**：采集脚本自己去 gov.cn 检索当年的公告并抓取解析。
- **手工**：`/settings` 页面可查看各年数据的来源、从官网刷新，
  或在服务器访问不到官网时**直接粘贴公告原文**灌入——解析与叠加逻辑与自动抓取完全一致。
- 两种方式都需要 API Key（在 `API_KEYS` 环境变量里配置）。

### 采集数据

```bash
./scripts/seed.sh 2026      # 默认抓当年 + 未来两年
```

会去 gov.cn 检索当年的节假日安排公告并落库；取不到就退回规则引擎推算。
