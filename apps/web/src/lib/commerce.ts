/**
 * 商务站点文案的**单一真相源**。
 *
 * 首页、定价页、API 文档页、导航、页脚全都从这里取文案。理由很直接：
 * 这几页讲的是同一件事（我们提供什么、怎么用、怎么接），文案一旦分家，
 * 就会出现「首页说 15 个端点，文档页列了 17 个」这种低级但致命的矛盾。
 *
 * 维护约定：
 * - 结构性数据（端点清单、功能清单）也放这里——它们是**内容**，不是代码。
 * - 改文案只改这里，不在页面里硬编码。
 *
 * ## 定位：免费开源
 *
 * 本站是免费开源项目，**没有付费墙、没有套餐、没有订阅**。
 * 所有数据类端点匿名可调、不收费；API Key 只是自部署实例用来提高限流、
 * 读后台数据的通道，不是购买凭证。
 */

/** 品牌与定位。 */
export const BRAND = {
  /** 站名。出现在 Logo、页脚、metadata、OpenAPI 的 info.title。 */
  name: '节假日',
  /** 一行定位语，用于页头副标题与分享卡片。 */
  tagline: '中国节假日 · 万年历 · 免费开源数据 API',
  /** 面向访客的完整介绍。 */
  intro:
    '把中国法定节假日、调休安排与 1900–2100 年的万年历，做成一条随时可调的 API，' +
    '免费开放，人事排班、考勤薪酬、企业日历与内容排期都能直接用。',
  /** 许可。源码公开，按 MIT 许可分发。 */
  license: 'MIT License',
} as const;

/**
 * 主导航。
 *
 * 分两组是因为产品导航（工具）和站点导航（文档/说明）服务的
 * 是两种人：前者是使用者，后者是开发者与潜在贡献者。挤在一行会两边都看不清。
 */
export const NAV_PRIMARY: ReadonlyArray<{ href: string; label: string; hint: string }> = [
  { href: '/calendar', label: '万年历', hint: '农历 · 干支 · 节气 · 法定假日' },
  { href: '/holidays', label: '节假日', hint: '年度放假与调休安排' },
  { href: '/almanac', label: '黄历', hint: '宜忌 · 冲煞 · 方位' },
  { href: '/horoscope', label: '星座', hint: '十二星座每日运势' },
  { href: '/calculator', label: '薪酬计算', hint: '加班工资估算' },
  { href: '/pension', label: '退休金计算', hint: '养老金测算 · 退休年龄' },
  { href: '/subjects', label: '选科推荐', hint: '高中选科 · 专业覆盖率' },
];

export const NAV_SECONDARY: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/schedule', label: '排班' },
  { href: '/timetable', label: '排课' },
  { href: '/solutions', label: '解决方案' },
  { href: '/open-source', label: '开源与免费' },
  { href: '/api-docs', label: 'API 文档' },
  { href: '/about', label: '关于' },
];

/** 导航栏右侧的行动号召。 */
export const NAV_CTA = { href: '/contact', label: '获取 API Key' } as const;

/** 首页 Hero。 */
export const HERO = {
  eyebrow: '免费开源 · 无需付费',
  title: '把法定节假日与万年历，做成一条随时可调的 API',
  subtitle:
    '1900–2100 年的公历 ⇄ 农历、干支、生肖、节气与法定节假日标记，匿名即可调用；' +
    '数据以国务院办公厅公告为准，源码完整开放，欢迎自建一个属于你自己的实例。',
  primaryCta: { href: '/api-docs', label: '查看 API 文档' },
  secondaryCta: { href: '/calendar', label: '直接使用万年历' },
} as const;

/**
 * 首页指标条。
 *
 * 只放**能被站上内容佐证**的数字（年份覆盖、端点数、许可），
 * 不放「服务 10000+ 企业」这类无法核实的说法——开源站点的可信度
 * 恰恰建立在没有夸大数字上。
 */
export const HERO_STATS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '¥0', label: '全部功能免费' },
  { value: '1900–2100', label: '万年历年份覆盖' },
  { value: 'MCP', label: 'AI 工具可直接调用' },
  { value: 'MIT', label: '许可，可自建' },
];

/** 产品能力矩阵。 */
export interface Capability {
  id: string;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
  points: string[];
}

export const CAPABILITIES: readonly Capability[] = [
  {
    id: 'perpetual-calendar',
    title: '万年历',
    description:
      '完整日历视图：公历日期、农历年月日、干支、生肖、节气与法定假日标记同屏，' +
      '支持 1900–2100 年任意一年、任意一月。',
    href: '/calendar',
    linkLabel: '打开万年历',
    points: ['农历与干支逐日换算', '24 节气按年给出落点', '闰月正确标注'],
  },
  {
    id: 'legal-holidays',
    title: '法定节假日',
    description:
      '以国务院办公厅公告为权威来源，覆盖放假区段与调休补班日；' +
      '未采集年份由规则引擎推算并如实标注来源。',
    href: '/holidays',
    linkLabel: '查看年度安排',
    points: ['放假区段自动合并', '调休补班单独标记', '每条数据带来源'],
  },
  {
    id: 'almanac',
    title: '黄历',
    description: '每日宜忌、冲煞、五行、彭祖百忌、吉神凶煞与喜神财神方位。',
    href: '/almanac',
    linkLabel: '查看今日黄历',
    points: ['宜忌各一项都有出处', '冲煞与方位齐全', '文化参考定位'],
  },
  {
    id: 'horoscope',
    title: '星座运势',
    description: '十二星座每日综合、爱情、事业、财富、健康五维评分与文字解读。',
    href: '/horoscope',
    linkLabel: '查看今日运势',
    points: ['12 星座 × 每日', '五维评分 + 解读', '幸运色与幸运数字'],
  },
  {
    id: 'payroll',
    title: '薪酬计算',
    description:
      '按《劳动法》第 44 条与 21.75 月计薪天数估算加班工资：法定节假日 3 倍、' +
      '休息日 2 倍、工作日 1 倍。',
    href: '/calculator',
    linkLabel: '打开计算器',
    points: ['21.75 月计薪天数', '逐日倍数明细', '引用的法条原文'],
  },
  {
    id: 'open-api',
    title: '开放 API',
    description:
      '统一响应信封、ETag 条件请求、OpenAPI 3.1 描述、匿名可调，' +
      '浏览器与后端都能直接调用。',
    href: '/api-docs',
    linkLabel: '阅读 API 文档',
    points: ['数据类端点全部公开', 'OpenAPI 3.1 规范', '匿名即可调用'],
  },
  {
    id: 'pension',
    title: '退休金计算',
    description:
      '按国发〔2005〕38 号的计发办法测算基本养老金，并按 2025 年起的渐进式延迟退休政策' +
      '推算法定退休年龄。',
    href: '/pension',
    linkLabel: '打开测算工具',
    points: ['基础 + 个人账户 + 过渡三部分', '法定退休年龄自动推算', '附计算依据条款'],
  },
  {
    id: 'shift-schedule',
    title: '人事排班',
    description:
      '按人员名单与排班条件生成月度排班表：避开不能上班的日期、固定周休日与法定假日，' +
      '尽量均衡，排不满明确列出缺口。',
    href: '/schedule',
    linkLabel: '打开排班工具',
    points: ['公平分配算法', '连排与周休约束', '缺口不隐瞒'],
  },
  {
    id: 'timetable',
    title: '排课系统',
    description:
      '按学期生成班级课表：课程目录与课时参考值来自教育部课程方案，' +
      '自动避开法定假日，报告教师冲突与未排满的课时。',
    href: '/timetable',
    linkLabel: '打开排课工具',
    points: ['小学到高中课程目录', '教师冲突检测', '法定假日自动停课'],
  },
  {
    id: 'subject-selection',
    title: '选科推荐',
    description:
      '按各科多次考试的位次推荐选科组合：先看专业覆盖率（能报哪些专业大类），' +
      '再看学科优势，并直接点出「选了物理没选化学」这类硬伤。',
    href: '/subjects',
    linkLabel: '打开选科工具',
    points: ['位次折算赋分', '专业覆盖率评估', '可选八卦选科（文化参考）'],
  },
  {
    id: 'mcp',
    title: 'MCP 工具',    description:
      '把本站的数据开放给 AI 工具：18 个只读工具与 2 个资源，' +
      '一句话就能问"今天什么日子""明年什么时候放假"。',
    href: '/api-docs',
    linkLabel: '看 MCP 接入说明',
    points: ['Streamable HTTP 传输', '20 个语义化工具', '只读，不改数据'],
  },
];

/** 应用场景。 */
export interface UseCase {
  id: string;
  title: string;
  description: string;
  endpoints: string[];
}

export const USE_CASES: readonly UseCase[] = [
  {
    id: 'hr-scheduling',
    title: '人事排班',
    description:
      '把法定假日与调休补班直接落到排班表，节假日排班规则不用每次手工核对公告。',
    endpoints: ['/calendar', '/holidays'],
  },
  {
    id: 'attendance-payroll',
    title: '考勤与薪酬',
    description:
      '按日返回法定/休息/工作属性与薪酬倍数，假期工资估算不用另写一套历法。',
    endpoints: ['/days', '/pay/calculate'],
  },
  {
    id: 'enterprise-calendar',
    title: '企业日历',
    description: '团队共享的万年历视图，农历、节气与节日一次到位，无需各自维护。',
    endpoints: ['/calendar', '/calendar/day'],
  },
  {
    id: 'campaign-planning',
    title: '内容与营销排期',
    description: '避开法定假日与农历忌日排期，节前节后的触达时间更有依据。',
    endpoints: ['/almanac', '/solar-terms'],
  },
  {
    id: 'hr-planning',
    title: '退休与人力规划',
    description:
      '测算个人退休后的养老金水平与法定退休年龄，提前看清替代率与缴费年限缺口。',
    endpoints: ['/pension/calculate', '/pension/statutory'],
  },
  {
    id: 'school-ops',
    title: '学校与机构排课',
    description:
      '按官方课程方案生成学期课表，法定假日自动停课，冲突与缺口一目了然。',
    endpoints: ['/timetable/generate', '/timetable/curriculum'],
  },
];

/**
 * 开源与免费。
 *
 * 这是替代「定价页」的内容：**说明没有付费墙**，并给出自部署路径。
 * 写成一份清单而不是营销话术，是因为读者来这一页通常是想确认
 * 「用起来要不要花钱」以及「能不能自己跑一份」。
 */
export const OPEN_SOURCE = {
  title: '全部功能免费，没有付费墙',
  summary:
    '本站是免费开源项目。万年历、黄历、星座、薪酬计算这些工具随便用，' +
    'API 的数据类端点也全部匿名开放、不限注册、不收费。' +
    '源码以 MIT 许可完整开放，你可以直接跑一份自己的实例。',
  points: [
    { title: '数据类端点全部公开', description: '万年历、节假日、黄历、星座、薪酬计算、批量导出——匿名可调，不需要 Key。' },
    { title: '没有订阅、没有套餐', description: '不存在「免费版 / 专业版 / 企业版」，也就不存在到期与涨价。' },
    { title: '源码完整开放', description: 'MIT 许可。可以 fork、可以自部署、可以改成你自己的样子。' },
    { title: '数据来源公开', description: '国务院办公厅公告 + lunar-javascript + 自研规则引擎，每条响应都标来源。' },
    { title: '自部署可控', description: '一个 MySQL 数据库 + Node 进程，Nginx 反代即可，内网也能跑。' },
    { title: 'API Key 不是购买凭证', description: 'Key 只用于提高限流与读取后台数据；自部署实例在 .env 里自己配。' },
  ],
  selfHostTitle: '三步自建一个实例',
  selfHostSteps: [
    { title: '1 · 拉取源码', description: 'git clone 后 npm install，Node 22+ 即可。' },
    { title: '2 · 采集数据', description: '运行 scripts/seed.sh 抓取国务院公告并生成数据库；无网络时自动退回规则引擎。' },
    { title: '3 · 起服务', description: '运行 scripts/api.sh 即可在同一端口（默认 :3856）同时提供 API 与站点；也可单独用 npm run dev --workspace @holiday/web 调试前端。' },
  ],
  licenseNote:
    '源码以 MIT 许可分发。数据本身来自公开发布的政府公告与开源历法库，' +
    '本站只做收录、排版与再分发。',
} as const;

/** API 端点清单（文档页与首页共用）。 */
export interface EndpointDoc {
  method: 'GET' | 'POST';
  path: string;
  summary: string;
  /** 是否需要 API Key。 */
  auth: 'none' | 'key';
}

export const ENDPOINTS: readonly EndpointDoc[] = [
  { method: 'GET', path: '/health', summary: '健康检查', auth: 'none' },
  { method: 'GET', path: '/health/ready', summary: '就绪检查（含数据库）', auth: 'none' },
  { method: 'GET', path: '/days/today', summary: '今日信息与下一个法定节假日', auth: 'none' },
  { method: 'GET', path: '/days', summary: '按年或按区间取每日条目', auth: 'none' },
  { method: 'GET', path: '/holidays', summary: '某年的法定假期区段清单', auth: 'none' },
  { method: 'GET', path: '/holidays/meta', summary: '传统节日元数据清单', auth: 'none' },
  { method: 'GET', path: '/almanac', summary: '黄历（宜忌、冲煞、干支）', auth: 'none' },
  { method: 'GET', path: '/horoscope', summary: '每日星座运势', auth: 'none' },
  { method: 'GET', path: '/zodiac-signs', summary: '十二星座静态元数据', auth: 'none' },
  { method: 'GET', path: '/calendar', summary: '万年历视图（按月或按年）', auth: 'none' },
  { method: 'GET', path: '/calendar/day', summary: '万年历单日详情（含完整黄历）', auth: 'none' },
  { method: 'GET', path: '/lunar', summary: '纯农历信息，可批量', auth: 'none' },
  { method: 'GET', path: '/solar-terms', summary: '某公历年的 24 个节气', auth: 'none' },
  { method: 'GET', path: '/export/calendar', summary: '批量导出万年历数据', auth: 'none' },
  { method: 'POST', path: '/pay/calculate', summary: '加班工资估算', auth: 'none' },
  { method: 'GET', path: '/pension/statutory', summary: '法定退休年龄（含延迟月数）', auth: 'none' },
  { method: 'POST', path: '/pension/calculate', summary: '基本养老金测算', auth: 'none' },
  { method: 'GET', path: '/pension/regions', summary: '各地区计发基数与过渡系数', auth: 'none' },
  { method: 'POST', path: '/schedule/month', summary: '月度排班', auth: 'none' },
  { method: 'GET', path: '/schedule/sample', summary: '排班示例名单', auth: 'none' },
  { method: 'POST', path: '/timetable/generate', summary: '学期排课', auth: 'none' },
  { method: 'GET', path: '/timetable/curriculum', summary: '课程目录与周课时参考', auth: 'none' },
  { method: 'POST', path: '/subjects/recommend', summary: '高中选科推荐', auth: 'none' },
  { method: 'GET', path: '/subjects/requirements', summary: '专业选科要求对照表', auth: 'none' },
  { method: 'GET', path: '/bazi', summary: '排八字（文化参考）', auth: 'none' },
  { method: 'POST', path: '/leads', summary: '反馈与咨询提交', auth: 'none' },
  { method: 'GET', path: '/proxy', summary: '全站代理（境外采集用）', auth: 'key' },
  { method: 'GET', path: '/admin/leads', summary: '读取咨询线索', auth: 'key' },
  { method: 'GET', path: '/admin/holiday-status', summary: '假日数据来源状态', auth: 'key' },
  { method: 'POST', path: '/admin/holiday-refresh', summary: '从 gov.cn 刷新某年假日', auth: 'key' },
  { method: 'POST', path: '/admin/holiday-import', summary: '灌入公告原文', auth: 'key' },
];

/** 首页代码示例（直接展示真实请求与真实响应结构）。 */
export const API_SAMPLE_REQUEST = `curl "https://your-domain.com/api/v1/calendar?year=2026&month=10"`;

export const API_SAMPLE_RESPONSE = `{
  "data": {
    "year": 2026,
    "month": 10,
    "days": [
      {
        "date": "2026-10-01",
        "weekday": "Thursday",
        "dayType": "legal",
        "holidayName": "国庆节",
        "payMultiplier": 3,
        "lunar": {
          "monthZh": "八月",
          "dayZh": "廿一",
          "ganzhiDay": "戊申",
          "shengXiao": "马"
        },
        "solarTerm": null
      }
    ],
    "solarTerms": [
      { "date": "2026-10-08", "name": "寒露" },
      { "date": "2026-10-23", "name": "霜降" }
    ]
  },
  "meta": { "source": "official", "generatedAt": "2026-10-01T00:00:00.000Z" }
}`;

/** 常见问题。 */
export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ: readonly FaqItem[] = [
  {
    question: '用起来要花钱吗？',
    answer:
      '不用。全部功能免费，没有订阅、没有套餐、没有付费墙。' +
      '数据类 API 端点匿名可调，不限注册；API Key 只是自部署实例用来提高限流和读取后台数据的通道。',
  },
  {
    question: '数据来源是什么？可信吗？',
    answer:
      '法定节假日来自国务院办公厅公告；农历、干支、生肖、节气由 lunar-javascript 计算；' +
      '公告未覆盖的部分由自研规则引擎推算。每条响应都带 meta.source 字段，' +
      '标明这批数据是「官方」还是「推算」。',
  },
  {
    question: '万年历能查多少年？',
    answer: '1900–2100 年任意公历日期都可以查询，超过范围会返回 400 并说明原因。',
  },
  {
    question: '法定节假日以哪个为准？',
    answer:
      '以国务院办公厅公告为准。规则引擎推算的结果只作为兜底，标注为 computed，' +
      '不能当作官方依据使用。',
  },
  {
    question: '我能自己部署一份吗？',
    answer:
      '能，源码以 MIT 许可完整开放。一个 MySQL 数据库加 Node 进程，' +
      '内网也能跑，数据采集脚本会自己去 gov.cn 抓公告。',
  },
  {
    question: 'AI 工具能直接调用本站吗？',
    answer:
      '可以。本站提供 MCP（Model Context Protocol）服务，端点 /mcp，' +
      '暴露 20 个只读工具（今日信息、假期清单、万年历、黄历、星座、排班、排课、养老金测算等）。' +
      '在 MCP 客户端里填上本站地址即可，全部工具都只读，不会改动数据。',
  },
  {
    question: '有调用频率限制吗？',
    answer:
      '有。匿名调用 120 次/分钟；带有效 API Key 的请求进入独立配额桶，600 次/分钟。' +
      '响应头带 X-RateLimit-* 可查剩余额度，自部署实例可自行调整。',
  },
  {
    question: '退休金计算按什么口径？',
    answer:
      '城镇职工基本养老保险：基础养老金与个人账户养老金按国发〔2005〕38 号计算，' +
      '计发月数取自该文件附表；法定退休年龄按 2025 年起的渐进式延迟退休政策推算，' +
      '最低缴费年限 2030 年起由 15 年逐步提高到 20 年。',
  },
  {
    question: '返回的数据有缓存吗？会不会很快过期？',
    answer:
      '有 ETag 与 Cache-Control。按具体年份、具体日期查询的接口缓存一天，' +
      '命中 ETag 时返回 304 不重传响应体；「今天」相关的接口缓存 5 分钟，' +
      '跨日翻页前会自然刷新。',
  },
];

/** 首页底部行动号召。 */
export const CTA_BAND = {
  title: '免费用起来，或自建一个实例',
  description:
    '先用公开端点验证接口形态与数据口径，确认可用之后再决定要不要自建。' +
    '纠错、建议与 API Key 申请都欢迎在「获取 API Key」里留言。',
  primary: { href: '/contact', label: '获取 API Key' },
  secondary: { href: '/api-docs', label: '先看 API 文档' },
} as const;

/** 页脚分组。 */
export const FOOTER_GROUPS: ReadonlyArray<{ title: string; links: ReadonlyArray<{ href: string; label: string }> }> = [
  {
    title: '产品',
    links: [
      { href: '/calendar', label: '万年历' },
      { href: '/holidays', label: '节假日' },
      { href: '/almanac', label: '黄历' },
      { href: '/horoscope', label: '星座' },
      { href: '/calculator', label: '薪酬计算' },
      { href: '/subjects', label: '选科推荐' },
      { href: '/pension', label: '退休金计算' },
      { href: '/schedule', label: '人事排班' },
      { href: '/timetable', label: '排课系统' },
    ],
  },
  {
    title: '开发者',
    links: [
      { href: '/api-docs', label: 'API 文档' },
      { href: '/api/v1/openapi.json', label: 'OpenAPI 规范' },
      { href: '/open-source', label: '开源与免费' },
      { href: '/dashboard', label: 'MCP / API 申请' },
      { href: '/admin', label: '后台管理' },
      { href: '/contact', label: '获取 API Key' },
    ],
  },
  {
    title: '项目',
    links: [
      { href: '/solutions', label: '解决方案' },
      { href: '/about', label: '关于本站' },
      { href: '/contact', label: '反馈与支持' },
    ],
  },
  {
    title: '法律',
    links: [
      { href: '/legal/terms', label: '使用条款' },
      { href: '/legal/privacy', label: '隐私政策' },
    ],
  },
];

/** 使用条款与隐私政策的正文。 */
export const LEGAL_TERMS_SECTIONS: ReadonlyArray<{ title: string; paragraphs: string[] }> = [
  {
    title: '服务内容',
    paragraphs: [
      '本站提供中国法定节假日、黄历、万年历、星座运势与薪酬计算的数据查询服务，' +
        '包含面向开发者的 REST API 接口。',
      '免费工具（万年历、黄历、星座、薪酬计算）与 API 端点共享同一套数据，' +
        '以 API 响应中的 meta.source 字段为准。',
    ],
  },
  {
    title: '免费与无付费墙',
    paragraphs: [
      '本站为免费开源项目，全部功能免费开放，不收取订阅费、不设付费墙、不限注册。' +
        'API Key 不是购买凭证，仅用于提高调用限流与访问后台数据接口。',
      '源码以 MIT 许可分发。使用者可以自行部署实例，自行决定对外的服务策略。',
    ],
  },
  {
    title: '数据准确性',
    paragraphs: [
      '法定节假日以国务院办公厅公布的公告为权威来源。本站展示的推算结果（meta.source 为 computed）' +
        '由规则引擎生成，可能与后续公告不一致。',
      '农历、干支、生肖与节气的换算由成熟开源库 lunar-javascript 完成，' +
        '不同历法流派（如真太阳时、择日）不在本站口径内。',
      '黄历与星座内容属于文化与娱乐参考，不构成任何决策建议。',
    ],
  },
  {
    title: '限流',
    paragraphs: [
      '为保证公共实例的可用性，匿名调用限 120 次/分钟，带有效 API Key 的调用限 600 次/分钟。' +
        '超出配额时接口返回 429 并在响应头中给出重试时间。',
      '自部署实例可自行调整限流与缓存策略。',
    ],
  },
  {
    title: '可用性',
    paragraphs: [
      '本站为自部署服务，不承诺 7×24 不间断运行。计划内的维护会在站内公告，' +
        '紧急故障的恢复时间不在承诺范围内。',
    ],
  },
  {
    title: '责任限制',
    paragraphs: [
      '本站提供的计算结果（包括薪酬估算）仅供参考，不构成法律、税务或人事决策建议。' +
        '因使用本站数据产生的决策后果由使用者自行承担。',
    ],
  },
];

export const LEGAL_PRIVACY_SECTIONS: ReadonlyArray<{ title: string; paragraphs: string[] }> = [
  {
    title: '我们收集什么',
    paragraphs: [
      '浏览公开页面与调用公开 API 时，不收集身份信息。服务端会记录请求日志（时间、路径、' +
        '来源 IP、User-Agent），用于排障与容量观测。',
      '通过「获取 API Key」表单提交时，我们收集你填写的称呼、邮箱、公司、电话、团队规模、' +
        '使用用途与需求描述。这些信息仅用于回复你的咨询。',
    ],
  },
  {
    title: 'Cookie',
    paragraphs: [
      '本站不使用 Cookie 做用户追踪，也不需要登录。',
    ],
  },
  {
    title: '第三方',
    paragraphs: [
      '本站的字体、脚本与图标全部自托管，不加载第三方统计与广告脚本。',
    ],
  },
  {
    title: '保留与删除',
    paragraphs: [
      '咨询线索保留至沟通结束后的合理期限，用于回访与必要的服务记录；' +
        '你随时可以要求删除。',
      '你可以向「反馈与支持」提交删除请求，我们会核验提交者身份后处理。',
    ],
  },
  {
    title: '变更',
    paragraphs: [
      '本政策如有变更，会在页面上更新并标注更新日期。',
    ],
  },
];
