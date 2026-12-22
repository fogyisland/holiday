import type { FastifyInstance } from 'fastify';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
// 与站点其它接口共用同一个 zod 实例：MCP SDK 同时支持 zod v3 / v4，
// 但若依赖树里残留嵌套的旧版 zod，v4 schema 与 SDK 类型会错位（构建报错）。
// 统一从 'zod' 引入 + 锁文件保持单一版本，避免出现双版本类型冲突。
import { z } from 'zod';
import type { DataStore } from '@holiday/db';
import { buildCalendarDay, buildCalendarMonth, buildCalendarYear, resolveDaysRange, resolveYearDays } from './calendar.js';
import { generateDaysForYear } from '@holiday/shared/holiday-rules';
import { getAlmanacDetail, getLunarDateInfo, getSolarTermsOfYear } from '@holiday/shared/lunar';
import { generateHoroscope } from '@holiday/shared/horoscope';
import { statutoryRetirement } from '@holiday/shared/pension';
import { calculatePension } from '@holiday/shared/pension';
import { generateSchedule } from '@holiday/shared/scheduling';
import { generateTimetable, ALL_SUBJECTS, subjectsOfStage, weeklyTotalForGrade } from '@holiday/shared/timetable';
import { buildOpenApiDocument } from './openapi.js';
import { LOCAL_ORIGIN } from '@holiday/shared/port';
import { findValidDbToken, getSessionUser, hasValidKey, type ApiKeyRecord } from './auth.js';
import { parseNoticeText } from '@holiday/shared/notice';
import { recommendSubjects } from '@holiday/shared/subjects';
import { calculateBazi, formatBazi } from '@holiday/shared/bazi';
import { calculatePay } from '@holiday/shared';

/**
 * MCP（Model Context Protocol）服务：把本站的数据开放给 AI 工具。
 *
 * 端点：`POST/GET/DELETE /mcp`（Streamable HTTP 传输，无状态模式）。
 *
 * 客户端配置示例：
 *
 * ```json
 * {
 *   "mcpServers": {
 *     "holiday": { "url": "https://your-domain/mcp" }
 *   }
 * }
 * ```
 *
 * ## 为什么暴露这么多工具
 *
 * AI 工具最怕"什么都要自己拼"：要查一个日期，得先知道该调哪个端点、
 * 参数怎么传、返回里哪几个字段有用。**一个工具 = 一件事**，让模型能
 * 按语义直接选工具，比给一份 18 个端点的 OpenAPI 让它自己拼参数可靠得多。
 *
 * 所有工具都是**只读或纯计算**：不写库、不改配置。写操作（假日刷新等）
 * 走 REST 接口，不进 MCP——AI 不该有改生产数据的权限。
 */

/** 把结果包成 MCP 的文本内容。 */
function text(value: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return {
    content: [
      {
        type: 'text',
        text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

/** 今天的日期（Asia/Shanghai）。 */
function todayInShanghai(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

export async function registerMcp(
  app: FastifyInstance,
  opts: { db: DataStore; apiKeys?: ApiKeyRecord[] },
): Promise<void> {
  const db = opts.db;
  const apiKeys = opts.apiKeys ?? [];

  app.route({
    method: ['POST', 'GET', 'DELETE'],
    url: '/mcp',
    handler: async (req, reply) => {
      // 如果后台开启了 MCP Token 审批门禁，则必须携带有效的 mcp/both Token、env Key 或管理员会话。
      const settings = await db.getSystemSettings();
      if (settings.requireTokenForMcp) {
        const dbToken = await findValidDbToken(req, db, ['mcp', 'both']);
        const envOk = hasValidKey(req, apiKeys);
        const sessionUser = await getSessionUser(req, db);
        if (!dbToken && !envOk && sessionUser?.role !== 'admin') {
          return reply.status(401).send({
            error: {
              code: 'MCP_TOKEN_REQUIRED',
              message: '当前站点已启用 MCP Token 审批门禁，请在后台申请并通过审批后通过 X-API-Key 或 Authorization: Bearer 传入 Token',
              requestId: req.id,
            },
          });
        }
      }

      // 无状态模式：每个请求新建一套 server + transport。
      const server = createMcpServer(db);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      reply.raw.on('close', () => {
        void transport.close();
        void server.close();
      });

      await server.connect(transport);
      await transport.handleRequest(req.raw, reply.raw, req.body);
    },
  });

  app.log.info('MCP 服务已挂载：/mcp');
}

/** 构建 MCP 服务器（每个请求一份）。 */
function createMcpServer(db: DataStore): McpServer {
  const server = new McpServer({
    name: 'holiday',
    version: '1.0.0',
  });

  // ---------- 查询类 ----------

  server.registerTool(
    'get_today',
    {
      title: '今日节假日信息',
      description:
        '今天的公历/农历、是否法定节假日或休息日、下一个法定节假日及倒计时天数。' +
        '适合回答"今天是什么日子""最近哪个节假日"。',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const today = todayInShanghai();
      const year = Number(today.slice(0, 4));
      const stored = await db.getDayByDate(today);
      const day = stored ?? generateDaysForYear(year).find((d) => d.date === today) ?? null;
      if (!day) return text({ date: today, message: '今日数据尚未生成' });
      const storedNext = await db.getNextLegalHoliday(today);
      const next =
        storedNext ??
        generateDaysForYear(year).find((d) => d.date > today && d.isLegalHoliday) ??
        generateDaysForYear(year + 1).find((d) => d.isLegalHoliday) ??
        null;
      return text({
        date: day.date,
        holidayName: day.holidayName,
        dayType: day.dayType,
        isLegalHoliday: day.isLegalHoliday,
        isMakeupWork: day.isMakeupWork,
        payMultiplier: day.payMultiplier,
        source: day.source,
        nextHoliday: next
          ? {
              name: next.holidayName,
              date: next.date,
              daysUntil: daysBetween(today, next.date),
            }
          : null,
      });
    },
  );

  server.registerTool(
    'get_holidays',
    {
      title: '某年的法定假期清单',
      description:
        '返回某公历年的法定假期区段（每段含起止日期与天数）与调休补班日。' +
        '适合回答"今年什么时候放假""有没有调休"。',
      inputSchema: {
        year: z.number().int().min(1900).max(2100).describe('公历年'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ year }) => {
      const { days, fromDatabase } = await resolveYearDays(db, year);
      const holidays = aggregateRanges(days);
      return text({
        year,
        fromDatabase,
        source: fromDatabase ? '公告收录' : '规则引擎推算',
        holidays,
        makeupWorkdays: days.filter((d) => d.isMakeupWork).map((d) => d.date),
      });
    },
  );

  server.registerTool(
    'get_calendar',
    {
      title: '万年历（按年或按月）',
      description:
        '返回某年某月（或整年）的日历数据：公历日期、星期、农历、干支、生肖、节气、' +
        '法定节假日与调休标记。适合做日历展示或批量核对。',
      inputSchema: {
        year: z.number().int().min(1900).max(2100).describe('公历年'),
        month: z.number().int().min(1).max(12).optional().describe('月份，不填取整年'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ year, month }) => {
      const data =
        month === undefined
          ? await buildCalendarYear(db, year)
          : await buildCalendarMonth(db, year, month);
      return text({
        year,
        month: month ?? null,
        fromDatabase: data.fromDatabase,
        days: data.days,
        solarTerms: data.solarTerms,
      });
    },
  );

  server.registerTool(
    'get_calendar_day',
    {
      title: '万年历单日详情',
      description:
        '某一天的完整信息：公历、农历、干支、生肖、节气、节日，以及当天的黄历' +
        '（宜忌、冲煞、值神、星宿、纳音、吉神方位、彭祖百忌）。',
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('日期 YYYY-MM-DD'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ date }) => {
      const year = Number(date.slice(0, 4));
      const stored = await db.getDayByDate(date);
      const dayRow = stored ?? generateDaysForYear(year).find((d) => d.date === date) ?? null;
      if (!dayRow) return text({ date, message: '该日期没有数据' });
      const terms = getSolarTermsOfYear(year);
      const termMap = new Map(terms.map((t) => [t.date, t.name] as const));
      const day = buildCalendarDay(dayRow, stored !== null, termMap);
      return text({ day, almanac: getAlmanacDetail(date) });
    },
  );

  server.registerTool(
    'get_lunar',
    {
      title: '农历换算',
      description: '把公历日期换算成农历（年月日、干支、生肖、传统节日）。',
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('日期 YYYY-MM-DD'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ date }) => text(getLunarDateInfo(date)),
  );

  server.registerTool(
    'get_solar_terms',
    {
      title: '二十四节气',
      description: '返回某公历年的 24 个节气及其公历日期。',
      inputSchema: {
        year: z.number().int().min(1900).max(2100).describe('公历年'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ year }) => text({ year, terms: getSolarTermsOfYear(year) }),
  );

  server.registerTool(
    'get_almanac',
    {
      title: '黄历宜忌',
      description: '某一天的黄历：宜、忌、冲煞、值神、星宿、纳音、吉神宜趋、凶煞宜忌、彭祖百忌。',
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('日期 YYYY-MM-DD'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ date }) => text(getAlmanacDetail(date)),
  );

  server.registerTool(
    'get_horoscope',
    {
      title: '星座运势',
      description: '某一天的十二星座运势（综合/爱情/事业/财富/健康评分与解读）。',
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('日期 YYYY-MM-DD'),
        sign: z.string().optional().describe('星座标识，如 capricorn；不填取全部'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ date, sign }) => {
      const signs = await db.getAllZodiacSigns();
      const targets = sign ? signs.filter((s) => s.sign === sign) : signs;
      const bySign = new Map((await db.getHoroscopesByDate(date)).map((h) => [h.sign, h] as const));
      const items = targets
        .map((meta) => {
          // 未采集日期按需现算（与采集器同一个生成器），避免返回空列表。
          const horoscope = bySign.get(meta.sign) ?? generateHoroscope(date, meta.sign);
          return {
            sign: meta.sign,
            nameZh: meta.nameZh,
            overall: horoscope.overall,
            love: horoscope.love,
            career: horoscope.career,
            wealth: horoscope.wealth,
            health: horoscope.health,
            luckyColor: horoscope.luckyColor,
            luckyNumber: horoscope.luckyNumber,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);
      return text({ date, items });
    },
  );

  // ---------- 计算类 ----------

  server.registerTool(
    'calculate_pay',
    {
      title: '加班工资估算',
      description:
        '按《劳动法》第 44 条估算区间内的加班工资：法定节假日 3 倍、休息日 2 倍、工作日 1 倍，' +
        '月计薪天数按 21.75 天。',
      inputSchema: {
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('开始日期'),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('结束日期'),
        baseSalary: z.number().min(0).describe('月工资'),
        salaryPeriod: z.enum(['monthly', 'daily', 'hourly']).describe('计薪周期'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ startDate, endDate, baseSalary, salaryPeriod }) => {
      const { days } = await resolveDaysRange(db, startDate, endDate);
      const dayOverrides: Record<string, 'work' | 'rest' | 'legal'> = {};
      const holidayNames: Record<string, string> = {};
      for (const day of days) {
        dayOverrides[day.date] = day.dayType;
        if (day.holidayName) holidayNames[day.date] = day.holidayName;
      }
      return text(
        calculatePay({
          startDate,
          endDate,
          baseSalary,
          salaryPeriod,
          dayOverrides,
          holidayNames,
        }),
      );
    },
  );

  server.registerTool(
    'calculate_pension',
    {
      title: '基本养老金测算',
      description:
        '按国发〔2005〕38 号测算基本养老金：基础养老金 + 个人账户养老金（+ 过渡性养老金），' +
        '给出替代率、法定退休年龄与最低缴费年限达标情况。',
      inputSchema: {
        gender: z.enum(['male', 'female50', 'female55']).describe('男职工 / 原55岁女 / 原50岁女'),
        birthYear: z.number().int().min(1940).max(2010),
        birthMonth: z.number().int().min(1).max(12),
        startYear: z.number().int().min(1950).max(2100).describe('参加工作年'),
        startMonth: z.number().int().min(1).max(12),
        contributionBase: z.number().min(100).describe('月缴费基数（元）'),
        wageBase: z.number().min(100).describe('退休时计发基数（元/月）'),
        contributionIndex: z.number().min(0.6).max(3).default(1).describe('平均缴费工资指数'),
        accountRate: z.number().min(0).max(10).default(3).describe('个人账户记账利率（%）'),
      },
      annotations: { readOnlyHint: true },
    },
    async (input) =>
      text(
        calculatePension({
          ...input,
          contributionIndex: input.contributionIndex ?? 1,
          accountRate: input.accountRate ?? 3,
        }),
      ),
  );

  server.registerTool(
    'get_statutory_retirement',
    {
      title: '法定退休年龄',
      description:
        '按 2025 年起的渐进式延迟退休政策，推算法定退休年龄与退休年月（含延迟月数）。',
      inputSchema: {
        gender: z.enum(['male', 'female50', 'female55']),
        birthYear: z.number().int().min(1940).max(2010),
        birthMonth: z.number().int().min(1).max(12),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ gender, birthYear, birthMonth }) =>
      text(statutoryRetirement(birthYear, birthMonth, gender)),
  );

  server.registerTool(
    'generate_shift_schedule',
    {
      title: '月度排班',
      description:
        '按人员名单与排班条件生成月度排班表：兼顾不能上班日期、固定周休、最大连续上班天数、' +
        '每月上限，并尽量均衡；排不满会明确给出缺口。',
      inputSchema: {
        month: z.string().regex(/^\d{4}-\d{2}$/).describe('排班月份 YYYY-MM'),
        staff: z
          .array(
            z.object({
              id: z.string(),
              name: z.string(),
              role: z.string().optional(),
              unavailableDates: z.array(z.string()).optional(),
              weeklyRestDays: z.array(z.number().int().min(0).max(6)).optional(),
              maxConsecutiveDays: z.number().int().min(1).max(31).optional(),
              maxWorkDaysPerMonth: z.number().int().min(0).max(31).optional(),
              availableShifts: z.array(z.string()).optional(),
            }),
          )
          .min(1),
        shifts: z
          .array(
            z.object({
              id: z.string(),
              name: z.string(),
              start: z.string(),
              end: z.string(),
            }),
          )
          .min(1),
        holidays: z.array(z.string()).optional().describe('法定假日，默认不排班'),
        allowHolidayWork: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (input) =>
      text(
        generateSchedule({
          month: input.month,
          staff: input.staff,
          shifts: input.shifts,
          constraints: {
            holidays: input.holidays,
            allowHolidayWork: input.allowHolidayWork,
            preferConsecutive: true,
          },
        }),
      ),
  );

  server.registerTool(
    'generate_timetable',
    {
      title: '学期排课',
      description:
        '按学期起止、每周上课日、每天节次、班级课时需求与教师任课情况生成课表，' +
        '自动避开法定假日，并报告教师冲突与未排满的课时。',
      inputSchema: {
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        weekdays: z.array(z.number().int().min(0).max(6)).min(1),
        periodsPerDay: z.number().int().min(1).max(16).default(8).describe('每天节次'),
        classes: z
          .array(
            z.object({
              id: z.string(),
              name: z.string(),
              grade: z.number().int().min(1).max(12),
              weeklyHours: z.record(z.string(), z.number().int().min(0).max(20)),
            }),
          )
          .min(1),
        teachers: z
          .array(
            z.object({
              id: z.string(),
              name: z.string(),
              subjects: z.array(z.string()),
            }),
          )
          .optional(),
        noClassDates: z.array(z.string()).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const periods = Array.from({ length: input.periodsPerDay ?? 8 }, (_, i) => ({
        index: i + 1,
        label: `第${i + 1}节`,
        slot: (i < 4 ? 'morning' : i < 7 ? 'afternoon' : 'evening') as
          | 'morning'
          | 'afternoon'
          | 'evening',
      }));
      return text(
        generateTimetable({
          startDate: input.startDate,
          endDate: input.endDate,
          weekdays: input.weekdays,
          periods,
          classes: input.classes,
          teachers: input.teachers,
          noClassDates: input.noClassDates,
          maxPeriodsPerDay: input.periodsPerDay ?? 8,
          allowConsecutiveSameSubject: true,
          maxConsecutiveSameSubject: 2,
        }),
      );
    },
  );

  // ---------- 选科推荐 ----------

  server.registerTool(
    'recommend_subjects',
    {
      title: '高中选科推荐',
      description:
        '按多次考试的分数与位次推荐选科组合：给出每个组合能报考的专业大类比例（专业覆盖率）、' +
        '学科优势与提示。可选传入出生信息做"八卦选科"（文化娱乐参考，不计入评分）。',
      inputSchema: {
        mode: z.enum(['3+3', '3+1+2']).describe('选科模式'),
        firstChoice: z.enum(['physics', 'history']).optional().describe('3+1+2 的首选科目'),
        subjects: z
          .array(
            z.object({
              subjectId: z
                .enum(['physics', 'chemistry', 'biology', 'politics', 'history', 'geography'])
                .describe('科目 id'),
              exams: z
                .array(
                  z.object({
                    score: z.number().optional().nullable().describe('原始分'),
                    rank: z.number().optional().nullable().describe('全省位次'),
                  }),
                )
                .describe('各次考试的分数与位次'),
              candidateCount: z
                .number()
                .optional()
                .nullable()
                .describe('该科全校选考人数（校内位次换算百分位的分母）'),
            }),
          )
          .describe('各科的考试数据'),
        rankStrategy: z
          .enum(['best', 'latest', 'average'])
          .optional()
          .describe('位次取最好/最近一次，或各次百分位取平均'),
        defaultCandidateCount: z.number().optional().describe('未填选考人数时的兜底人数（全校）'),
        bazi: z
          .object({
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            hour: z.number().int().min(0).max(23).optional(),
          })
          .optional()
          .describe('出生信息（可选，八字属文化娱乐参考）'),
      },
      annotations: { readOnlyHint: true },
    },
    async (input) =>
      text(
        recommendSubjects({
          mode: input.mode,
          firstChoice: input.firstChoice,
          subjects: input.subjects,
          rankStrategy: input.rankStrategy,
          defaultCandidateCount: input.defaultCandidateCount,
          bazi: input.bazi ?? null,
        }),
      ),
  );

  server.registerTool(
    'get_bazi',
    {
      title: '排八字',
      description:
        '按公历出生日期与时辰排出四柱（年柱以立春分界、月柱以节气分界、日柱用儒略日、时柱用五鼠遁），' +
        '并统计五行分布。属传统文化，仅供文化参考。',
      inputSchema: {
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('公历出生日期'),
        hour: z.number().int().min(0).max(23).optional().describe('出生小时'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ date, hour }) => {
      const bazi = calculateBazi(date, hour ?? null);
      return text({
        date: bazi.date,
        birthHour: bazi.birthHour,
        pillars: formatBazi(bazi),
        elementCounts: bazi.elementCounts,
        weakest: bazi.weakest,
        strongest: bazi.strongest,
        boundaryNote: bazi.boundaryNote,
      });
    },
  );

  // ---------- 元信息类 ----------

  server.registerTool(
    'list_api_endpoints',
    {
      title: 'API 端点清单',
      description: '列出本站全部 REST 端点及其用途，便于模型知道还能查什么。',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const doc = buildOpenApiDocument({
        apiKeysConfigured: true,
        serverUrl: LOCAL_ORIGIN,
      });
      const paths = doc.paths as Record<string, Record<string, { summary?: string }>>;
      const list = Object.entries(paths).map(([path, methods]) => ({
        path: `/api/v1${path}`,
        methods: Object.keys(methods),
        summary: Object.values(methods)[0]?.summary ?? '',
      }));
      return text(list);
    },
  );

  server.registerTool(
    'get_openapi',
    {
      title: 'OpenAPI 规范',
      description: '返回完整的 OpenAPI 3.1 描述（JSON），含所有 schema 与参数定义。',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(
        buildOpenApiDocument({
          apiKeysConfigured: true,
          serverUrl: LOCAL_ORIGIN,
        }),
      ),
  );

  server.registerTool(
    'get_curriculum',
    {
      title: '课程目录与周课时参考',
      description:
        '返回小学到高中的课程目录、官方课时比例区间与每周课时参考值，以及依据文件出处。',
      inputSchema: {
        stage: z.enum(['primary', 'junior', 'senior']).optional().describe('学段，不填取全部'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ stage }) =>
      text({
        subjects: stage ? subjectsOfStage(stage) : ALL_SUBJECTS,
        weeklyTotals: {
          '小学一至二年级': weeklyTotalForGrade(1),
          '小学三至六年级': weeklyTotalForGrade(4),
          '初中七至九年级': weeklyTotalForGrade(8),
        },
        sources: [
          '《义务教育课程方案和课程标准（2022年版）》教材〔2022〕2号',
          '《普通高中课程方案（2017年版2020年修订）》',
        ],
      }),
  );

  server.registerTool(
    'get_holiday_status',
    {
      title: '假日数据来源状态',
      description:
        '返回各年份的法定节假日数据是「国务院公告收录」还是「规则引擎推算」，' +
        '以及推算结果的公告地址（若有）。',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const rows = (await db.getYearSummaries()).map((s) => ({
        year: s.year,
        days: s.days,
        source: s.officialDays > 0 ? 'official' : 'computed',
        officialDays: s.officialDays,
        makeupWorkdays: s.makeupWorkdays,
        sourceUrl: s.sourceUrl,
      }));
      return text(rows);
    },
  );

  server.registerTool(
    'parse_holiday_notice',
    {
      title: '解析节假日公告原文',
      description:
        '把国务院办公厅公告的**原文**解析成假期区段与补班日。' +
        '用于核对本站数据，或把新公告直接灌进数据库。',
      inputSchema: {
        year: z.number().int().min(1900).max(2100).describe('公告所属年份'),
        text: z.string().min(20).describe('公告原文（纯文本）'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ year, text: noticeText }) => text(parseNoticeText(noticeText, year)),
  );

  // ---------- 资源 ----------

  server.registerResource(
    'holiday-day',
    'holiday://day/{date}',
    {
      title: '单日万年历',
      description: '按日期读取该天的万年历 + 黄历 JSON。',
      mimeType: 'application/json',
    },
    async (uri: URL) => {
      // 取 URL 最后一段：holiday://day/2026-10-01 → 2026-10-01
      const date = uri.href.split('/').filter(Boolean).pop() ?? '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new Error('日期格式应为 YYYY-MM-DD');
      }
      const year = Number(date.slice(0, 4));
      const stored = await db.getDayByDate(date);
      const dayRow = stored ?? generateDaysForYear(year).find((d) => d.date === date) ?? null;
      if (!dayRow) throw new Error('该日期没有数据');
      const terms = getSolarTermsOfYear(year);
      const termMap = new Map(terms.map((t) => [t.date, t.name] as const));
      const day = buildCalendarDay(dayRow, stored !== null, termMap);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ day, almanac: getAlmanacDetail(date) }, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    'curriculum',
    'holiday://curriculum',
    {
      title: '课程目录',
      description: '小学到高中的课程目录与课时参考值。',
      mimeType: 'application/json',
    },
    async (uri: URL) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              subjects: subjectsOfStage('primary'),
              weeklyTotals: {
                '小学一至二年级': weeklyTotalForGrade(1),
                '小学三至六年级': weeklyTotalForGrade(4),
                '初中七至九年级': weeklyTotalForGrade(8),
              },
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  return server;
}

/** 把某年的日序列聚合成假期区段。 */
function aggregateRanges(days: Array<{
  date: string;
  holidayName: string | null;
  isLegalHoliday: boolean;
  isObservedOff: boolean;
  isMakeupWork: boolean;
}>): Array<{
  name: string;
  start: string;
  end: string;
  days: number;
  legalDays: number;
}> {
  const inRange = days.filter((d) => (d.isLegalHoliday || d.isObservedOff) && d.holidayName);
  const ranges: Array<{
    name: string;
    start: string;
    end: string;
    days: number;
    legalDays: number;
  }> = [];

  for (const day of inRange) {
    const last = ranges[ranges.length - 1];
    const adjacent =
      last !== undefined &&
      last.name === day.holidayName &&
      daysBetween(last.end, day.date) === 1;
    if (last && adjacent) {
      last.end = day.date;
      last.days += 1;
      if (day.isLegalHoliday) last.legalDays += 1;
      continue;
    }
    ranges.push({
      name: day.holidayName ?? '法定节假日',
      start: day.date,
      end: day.date,
      days: 1,
      legalDays: day.isLegalHoliday ? 1 : 0,
    });
  }
  return ranges;
}

/** 两个日期相差几天。 */
function daysBetween(a: string, b: string): number {
  const toTime = (s: string): number => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toTime(b) - toTime(a)) / 86_400_000);
}
