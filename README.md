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
| `/open-source`、`/solutions`、`/api-docs`、`/contact` | 开源与免费 / 解决方案 / API 文档 / 获取 Key |
| `/legal/terms`、`/legal/privacy` | 使用条款 / 隐私政策 |

## API

基址：`/api/v1`（**站点同源路径**，由 :3856 的 Fastify 原生提供；无需 CORS）。

**响应信封**：成功 `{ data, meta: { source, generatedAt } }`；失败
`{ error: { code, message, requestId } }`。所有响应带 `ETag` 与 `Cache-Control`，
支持 `If-None-Match` 条件请求（命中即 304）。

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| GET | `/health` | 公开 | 健康检查 |
| GET | `/days/today` | 公开 | 今日信息与下一个法定节假日 |
| GET | `/days` | 公开 | 按年或按区间取每日条目 |
| GET | `/holidays` | 公开 | 某年的法定假期区段清单 |
| GET | `/holidays/meta`、`/holidays/meta/{id}` | 公开 | 传统节日元数据 |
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
| POST | `/schedule/month` | 公开 | 月度排班 |
| GET | `/schedule/sample` | 公开 | 排班示例名单 |
| POST | `/timetable/generate` | 公开 | 学期排课 |
| GET | `/timetable/curriculum` | 公开 | 课程目录与周课时参考 |
| POST | `/leads` | 公开 | 反馈与咨询提交 |
| GET | `/proxy` | **需 Key** | 全站代理（供境外部署的采集器抓取白名单域名） |
| GET | `/admin/leads` | **需 Key** | 读取咨询线索 |
| GET | `/admin/holiday-status` | **需 Key** | 假日数据来源状态 |
| POST | `/admin/holiday-refresh` | **需 Key** | 从 gov.cn 刷新某年假日 |
| POST | `/admin/holiday-import` | **需 Key** | 灌入公告原文 |
| GET | `/openapi.json` | 公开 | OpenAPI 3.1 描述 |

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

### 全站代理（供境外部署使用）

`GET /api/v1/proxy?url=<编码后的地址>`：代抓白名单内的页面（默认
`www.gov.cn`、`www.moe.gov.cn` 等政府与教育域名，可用 `PROXY_ALLOW_HOSTS` 扩充），
供**位于境外**的采集服务器使用——从境外直连 gov.cn 常常很慢或被限流。

安全约束：需要 API Key；目标域名解析到内网地址一律拒绝（防 SSRF）；
单响应上限 8MB、超时 20 秒。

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
./scripts/api.sh        # 本地 / systemd / 直接调用（无需 Docker）
```

环境变量：`PORT`（默认取 `package.json` 的 `config.port`，即 3856）、`HOST`（默认 0.0.0.0）、
`DB_PATH`（默认 `data/holiday.db`）、`LOG_LEVEL`（默认 info）、`API_KEYS`、
`CORS_ORIGINS`（默认允许任意来源）、`PUBLIC_API_URL`、`WEB_APP_DIR`（站点目录，默认 `apps/web`；置空则只提供 API）、
`PROXY_ALLOW_HOSTS`（代理白名单）。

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
