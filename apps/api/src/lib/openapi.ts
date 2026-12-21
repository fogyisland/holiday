/**
 * OpenAPI 3.1 描述文档。
 *
 * 单独成文件而不是塞进路由里：这份文档有 1000+ 行，
 * 和路由逻辑混在一起会让两边都不好读。
 *
 * 为什么要它：商务 API 的第一道门槛是「别人能不能在十分钟内接上」。
 * 机器可读的 OpenAPI 文档 + 站点上的 `/api-docs` 页面，
 * 是把这道门槛降到最低的最低成本做法。
 */

export interface OpenApiOptions {
  /** 服务端是否配置了 API Key（决定企业级端点在文档里标注为可用还是关闭）。 */
  apiKeysConfigured: boolean;
  /** 文档里的服务器地址。 */
  serverUrl: string;
}

interface PathItem {
  get?: OperationObject;
  post?: OperationObject;
}

interface OperationObject {
  tags: string[];
  summary: string;
  description?: string;
  operationId: string;
  parameters?: Array<{
    name: string;
    in: 'query' | 'header' | 'path';
    required?: boolean;
    description?: string;
    schema: Record<string, unknown>;
  }>;
  requestBody?: {
    required: boolean;
    content: Record<string, { schema: Record<string, unknown> }>;
  };
  responses: Record<string, Record<string, unknown>>;
  security?: Array<Record<string, string[]>>;
}

const ERROR_RESPONSE = {
  description: '错误响应',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
    },
  },
};

function ok(dataRef: string, description = '成功'): Record<string, unknown> {
  return {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            data: { $ref: dataRef },
            meta: { $ref: '#/components/schemas/Meta' },
          },
          required: ['data', 'meta'],
        },
      },
    },
  };
}

function queryParam(
  name: string,
  description: string,
  schema: Record<string, unknown>,
  required = false,
): NonNullable<OperationObject['parameters']>[number] {
  return { name, in: 'query', required, description, schema };
}

export function buildOpenApiDocument(options: OpenApiOptions): Record<string, unknown> {
  const yearSchema = {
    type: 'integer',
    minimum: 1900,
    maximum: 2100,
    description: '公历年，万年历支持区间。',
  };
  const dateSchema = {
    type: 'string',
    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
    description: '公历日期，格式 YYYY-MM-DD。',
  };

  const paths: Record<string, PathItem> = {
    '/health': {
      get: {
        tags: ['系统'],
        summary: '健康检查',
        operationId: 'getHealth',
        responses: {
          '200': {
            description: '服务正常',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/days/today': {
      get: {
        tags: ['节假日'],
        summary: '今日信息与下一个法定节假日',
        operationId: 'getToday',
        responses: { '200': ok('#/components/schemas/Day'), '503': ERROR_RESPONSE },
      },
    },
    '/days': {
      get: {
        tags: ['节假日'],
        summary: '按年（或区间）获取每日条目',
        operationId: 'getDays',
        parameters: [
          queryParam('year', '公历年', yearSchema),
          queryParam('from', '起始日期', dateSchema),
          queryParam('to', '结束日期', dateSchema),
        ],
        responses: { '200': ok('#/components/schemas/DayList'), '400': ERROR_RESPONSE },
      },
    },
    '/holidays': {
      get: {
        tags: ['节假日'],
        summary: '某年的法定假期区段清单',
        operationId: 'getHolidayRanges',
        parameters: [queryParam('year', '公历年', yearSchema, true)],
        responses: { '200': ok('#/components/schemas/HolidayRangeList'), '400': ERROR_RESPONSE },
      },
    },
    '/holidays/meta': {
      get: {
        tags: ['节假日'],
        summary: '传统节日元数据清单',
        operationId: 'getHolidaysMetaList',
        responses: { '200': ok('#/components/schemas/HolidaysMetaList') },
      },
    },
    '/holidays/meta/{id}': {
      get: {
        tags: ['节假日'],
        summary: '单个传统节日元数据',
        operationId: 'getHolidaysMeta',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: '节日标识，如 spring-festival。',
            schema: { type: 'string' },
          },
        ],
        responses: { '200': ok('#/components/schemas/HolidaysMeta'), '404': ERROR_RESPONSE },
      },
    },
    '/almanac': {
      get: {
        tags: ['黄历'],
        summary: '黄历（宜忌、冲煞、干支）',
        operationId: 'getAlmanac',
        parameters: [
          queryParam('date', '单日', dateSchema),
          queryParam('from', '区间起始', dateSchema),
          queryParam('to', '区间结束', dateSchema),
        ],
        responses: { '200': ok('#/components/schemas/AlmanacList'), '400': ERROR_RESPONSE },
      },
    },
    '/horoscope': {
      get: {
        tags: ['星座'],
        summary: '每日星座运势',
        operationId: 'getHoroscope',
        parameters: [
          queryParam('date', '公历日期', dateSchema),
          queryParam('sign', '星座标识，如 capricorn', { type: 'string' }),
        ],
        responses: { '200': ok('#/components/schemas/HoroscopeList'), '400': ERROR_RESPONSE },
      },
    },
    '/zodiac-signs': {
      get: {
        tags: ['星座'],
        summary: '12 星座静态元数据',
        operationId: 'getZodiacSigns',
        responses: { '200': ok('#/components/schemas/ZodiacSignList') },
      },
    },
    '/calendar': {
      get: {
        tags: ['万年历'],
        summary: '万年历视图（按月或按年）',
        description:
          '返回公历 + 农历 + 干支 + 生肖 + 节气 + 法定节假日标记的完整日历。' +
          '不传 year 时默认返回当前月份（缓存时间较短）。',
        operationId: 'getCalendar',
        parameters: [
          queryParam('year', '公历年', yearSchema),
          queryParam('month', '月份 1-12', { type: 'integer', minimum: 1, maximum: 12 }),
        ],
        responses: { '200': ok('#/components/schemas/CalendarResponse'), '400': ERROR_RESPONSE },
      },
    },
    '/calendar/day': {
      get: {
        tags: ['万年历'],
        summary: '万年历单日详情（含完整黄历）',
        operationId: 'getCalendarDay',
        parameters: [queryParam('date', '公历日期', dateSchema, true)],
        responses: { '200': ok('#/components/schemas/CalendarDayDetail'), '400': ERROR_RESPONSE },
      },
    },
    '/lunar': {
      get: {
        tags: ['万年历'],
        summary: '纯农历信息（可批量）',
        operationId: 'getLunar',
        parameters: [
          queryParam('date', '单日', dateSchema),
          queryParam('from', '区间起始', dateSchema),
          queryParam('to', '区间结束', dateSchema),
        ],
        responses: { '200': ok('#/components/schemas/LunarList'), '400': ERROR_RESPONSE },
      },
    },
    '/solar-terms': {
      get: {
        tags: ['万年历'],
        summary: '某公历年的 24 个节气',
        operationId: 'getSolarTerms',
        parameters: [queryParam('year', '公历年', yearSchema, true)],
        responses: { '200': ok('#/components/schemas/SolarTermList'), '400': ERROR_RESPONSE },
      },
    },
    '/pay/calculate': {
      post: {
        tags: ['薪酬'],
        summary: '按《劳动法》第 44 条估算薪酬',
        operationId: 'calculatePay',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PayInput' },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/PayResult'), '400': ERROR_RESPONSE },
      },
    },
    '/export/calendar': {
      get: {
        tags: ['万年历'],
        summary: '批量导出万年历数据',
        description:
          '公开可用，无需 Key。单次最多 366 天；限流 30 次/分钟（响应可能上百 KB）。',
        operationId: 'exportCalendar',
        parameters: [
          queryParam('from', '起始日期', dateSchema, true),
          queryParam('to', '结束日期', dateSchema, true),
        ],
        responses: { '200': ok('#/components/schemas/ExportResponse'), '400': ERROR_RESPONSE },
      },
    },
    '/pension/statutory': {
      get: {
        tags: ['养老金'],
        summary: '法定退休年龄（含延迟月数）',
        description:
          '按 2025 年起的渐进式延迟法定退休年龄政策推算：' +
          '男职工每四个月延迟一个月至 63 周岁；原 55 周岁女职工每四个月延迟一个月至 58 周岁；' +
          '原 50 周岁女职工每两个月延迟一个月至 55 周岁。',
        operationId: 'getStatutoryRetirement',
        parameters: [
          queryParam('birthYear', '出生年', { type: 'integer', minimum: 1940, maximum: 2010 }, true),
          queryParam('birthMonth', '出生月 1-12', { type: 'integer', minimum: 1, maximum: 12 }, true),
          queryParam('gender', 'male | female50 | female55', { type: 'string' }, true),
        ],
        responses: { '200': ok('#/components/schemas/StatutoryRetirement'), '400': ERROR_RESPONSE },
      },
    },
    '/pension/calculate': {
      post: {
        tags: ['养老金'],
        summary: '基本养老金测算',
        description:
          '按国发〔2005〕38 号测算：基础养老金 + 个人账户养老金（+ 过渡性养老金），' +
          '并给出替代率与计算依据。',
        operationId: 'calculatePension',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PensionInput' },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/PensionResult'), '400': ERROR_RESPONSE },
      },
    },
    '/schedule/month': {
      post: {
        tags: ['排班'],
        summary: '月度排班',
        description:
          '按人员名单与排班条件生成月度排班表：避开不能上班的日期、固定周休日与法定假日，' +
          '尽量均衡；排不满会明确给出缺口。',
        operationId: 'generateShiftSchedule',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ScheduleInput' },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/ScheduleResult'), '400': ERROR_RESPONSE },
      },
    },
    '/schedule/sample': {
      get: {
        tags: ['排班'],
        summary: '排班示例名单',
        description: '返回一份示例人员名单、班次与当月法定假日，便于直接上手改。',
        operationId: 'getScheduleSample',
        parameters: [queryParam('month', '月份 YYYY-MM', { type: 'string' })],
        responses: { '200': ok('#/components/schemas/ScheduleInput') },
      },
    },
    '/timetable/generate': {
      post: {
        tags: ['排课'],
        summary: '学期排课',
        description:
          '按学期起止、每周上课日、每天节次、班级课时需求与教师任课情况生成课表，' +
          '自动避开法定假日，并报告教师冲突与未排满的课时。',
        operationId: 'generateTimetable',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/TimetableInput' },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/TimetableResult'), '400': ERROR_RESPONSE },
      },
    },
    '/timetable/curriculum': {
      get: {
        tags: ['排课'],
        summary: '课程目录与周课时参考',
        description:
          '小学到高中的课程目录、官方课时比例区间与每周课时参考值，以及依据文件出处。',
        operationId: 'getCurriculum',
        parameters: [
          queryParam('stage', 'primary | junior | senior', { type: 'string' }),
        ],
        responses: { '200': ok('#/components/schemas/Curriculum') },
      },
    },
    '/subjects/recommend': {
      post: {
        tags: ['选科'],
        summary: '高中选科推荐',
        description:
          '按各科多次考试的分数与全省位次推荐选科组合：专业覆盖率（能报哪些专业大类）、' +
          '学科优势（校内位次的模拟赋分）与风险提示。可选传入出生信息做"八卦选科"（文化娱乐参考，不计入评分）。',
        operationId: 'recommendSubjects',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SubjectSelectionInput' },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/SubjectRecommendation'), '400': ERROR_RESPONSE },
      },
    },
    '/subjects/requirements': {
      get: {
        tags: ['选科'],
        summary: '专业选科要求对照表',
        description:
          '专业大类与选科要求的对照表，依据《普通高校本科招生专业选考科目要求指引（试行）》。',
        operationId: 'getSubjectRequirements',
        responses: { '200': ok('#/components/schemas/SubjectRequirements') },
      },
    },
    '/bazi': {
      get: {
        tags: ['选科'],
        summary: '排八字（文化参考）',
        description:
          '按公历出生日期与时辰排出四柱（年柱以立春分界、月柱以节气分界、日柱用儒略日、时柱用五鼠遁）' +
          '并统计五行分布。属传统文化，仅供文化参考。',
        operationId: 'getBazi',
        parameters: [
          queryParam('date', '公历出生日期', { type: 'string' }, true),
          queryParam('hour', '出生小时 0-23', { type: 'integer' }),
        ],
        responses: { '200': ok('#/components/schemas/Bazi'), '400': ERROR_RESPONSE },
      },
    },
    '/leads': {
      post: {
        tags: ['商务'],
        summary: '提交商务咨询线索',
        description: '站点「联系我们」表单的落地端点。',
        operationId: 'createLead',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LeadInput' },
            },
          },
        },
        responses: {
          '201': ok('#/components/schemas/LeadReceipt'),
          '400': ERROR_RESPONSE,
          '429': ERROR_RESPONSE,
        },
      },
    },
  };

  if (options.apiKeysConfigured) {
    paths['/proxy'] = {
      get: {
        tags: ['代理'],
        summary: '全站代理',
        description:
          '代抓白名单内的外部页面（默认政府与教育域名），供位于境外的采集器使用。' +
          '需要 API Key；目标解析到内网地址会被拒绝。',
        operationId: 'proxyFetch',
        security: [{ ApiKeyAuth: [] }],
        parameters: [queryParam('url', '目标地址（须在白名单内）', { type: 'string' }, true)],
        responses: {
          '200': { description: '上游内容', content: { 'text/html': {} } },
          '400': ERROR_RESPONSE,
          '403': ERROR_RESPONSE,
        },
      },
    };
    paths['/admin/holiday-status'] = {
      get: {
        tags: ['后台'],
        summary: '假日数据来源状态',
        description: '各年份的法定节假日数据是「国务院公告收录」还是「规则引擎推算」。',
        operationId: 'getHolidayStatus',
        security: [{ ApiKeyAuth: [] }],
        responses: { '200': ok('#/components/schemas/HolidayStatusList'), '401': ERROR_RESPONSE },
      },
    };
    paths['/admin/holiday-refresh'] = {
      post: {
        tags: ['后台'],
        summary: '从 gov.cn 刷新某年假日',
        description:
          '检索并抓取国务院办公厅公告，解析后叠加到规则引擎结果并落库。' +
          '解析不可信时拒绝写入。',
        operationId: 'refreshHoliday',
        security: [{ ApiKeyAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { year: { type: 'integer' } },
                required: ['year'],
              },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/HolidayRefreshResult'), '401': ERROR_RESPONSE },
      },
    };
    paths['/admin/holiday-import'] = {
      post: {
        tags: ['后台'],
        summary: '灌入公告原文',
        description:
          '服务器访问不到官网时，直接粘贴公告原文；解析与叠加逻辑与自动抓取完全一致。',
        operationId: 'importHolidayNotice',
        security: [{ ApiKeyAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  year: { type: 'integer' },
                  text: { type: 'string' },
                  sourceUrl: { type: 'string' },
                },
                required: ['year', 'text'],
              },
            },
          },
        },
        responses: { '200': ok('#/components/schemas/HolidayRefreshResult'), '400': ERROR_RESPONSE },
      },
    };
    paths['/admin/leads'] = {
      get: {
        tags: ['商务'],
        summary: '读取商务咨询线索',
        description:
          '需要 API Key。这是唯一一个不公开的数据端点——它会读出访客留的联系方式。' +
          '服务端未配置 API_KEYS 时该端点不开放。',
        operationId: 'listLeads',
        security: [{ ApiKeyAuth: [] }],
        parameters: [queryParam('limit', '返回条数上限（1-500）', { type: 'integer' })],
        responses: { '200': ok('#/components/schemas/LeadList'), '401': ERROR_RESPONSE, '403': ERROR_RESPONSE },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: '节假日数据 API',
      version: '1.0.0',
      description:
        '中国法定节假日、万年历（农历 / 干支 / 生肖 / 节气）、黄历、星座与薪酬计算的 REST API。' +
        '本站为免费开源项目：数据类端点全部公开、匿名可调、不收费。' +
        '所有响应使用统一信封 `{ data, meta }`；错误响应使用 `{ error: { code, message, requestId } }`。' +
        '响应头带 `ETag` 与 `Cache-Control`，支持条件请求（`If-None-Match` → 304）。',
      contact: {
        name: '节假日',
        url: 'https://example.com/contact',
      },
      license: {
        name: 'MIT License',
        url: 'https://example.com/legal/terms',
      },
    },
    servers: [{ url: options.serverUrl, description: '生产环境' }],    tags: [
      { name: '万年历', description: '公历 ⇄ 农历、干支、生肖、节气的换算与日历视图' },
      { name: '节假日', description: '法定节假日、调休与传统节日元数据' },
      { name: '黄历', description: '每日宜忌、冲煞、五行、方位' },
      { name: '星座', description: '十二星座每日运势' },
      { name: '薪酬', description: '加班工资估算' },
      { name: '养老金', description: '基本养老金测算与法定退休年龄推算' },
      { name: '商务', description: '商务咨询线索' },
      { name: '系统', description: '健康检查' },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description:
            'API Key。也可用 `Authorization: Bearer <key>` 传入。' +
            '仅后台端点需要；自部署实例在 API_KEYS 环境变量里自行配置。',
        },
      },
      schemas: {
        Meta: {
          type: 'object',
          properties: {
            source: {
              type: 'string',
              enum: ['official', 'computed', 'manual'],
              description: '数据来源：official=国务院公告，computed=规则引擎/算法计算。',
            },
            generatedAt: { type: 'string', format: 'date-time' },
          },
          required: ['source', 'generatedAt'],
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'INVALID_QUERY' },
                message: { type: 'string', example: '参数无效' },
                requestId: { type: 'string', description: '与响应头 X-Request-Id 一致。' },
              },
              required: ['code', 'message', 'requestId'],
            },
          },
          required: ['error'],
        },
        Day: {
          type: 'object',
          properties: {
            date: { type: 'string', example: '2026-10-01' },
            year: { type: 'integer', example: 2026 },
            isLegalHoliday: { type: 'boolean' },
            isObservedOff: { type: 'boolean', description: '与法定节假日相连的休息日。' },
            isMakeupWork: { type: 'boolean', description: '调休补班日。' },
            holidayName: { type: 'string', nullable: true, example: '国庆节' },
            dayType: { type: 'string', enum: ['work', 'rest', 'legal'] },
            payMultiplier: { type: 'number', description: '薪酬倍数：法定 3 / 休息 2 / 工作 1。' },
            source: { type: 'string', enum: ['official', 'computed', 'manual'] },
            sourceUrl: { type: 'string', nullable: true },
            notes: { type: 'string', nullable: true },
          },
          required: ['date', 'year', 'dayType', 'payMultiplier', 'source'],
        },
        DayList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            year: { type: 'integer' },
            days: { type: 'array', items: { $ref: '#/components/schemas/Day' } },
          },
        },
        LunarInfo: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            lunarYear: { type: 'integer', description: '农历年。' },
            lunarMonth: { type: 'integer', description: '农历月（绝对值）。' },
            lunarDay: { type: 'integer' },
            isLeapMonth: { type: 'boolean' },
            monthZh: { type: 'string', example: '八月' },
            dayZh: { type: 'string', example: '廿一' },
            shengXiao: { type: 'string', example: '马' },
            ganzhiYear: { type: 'string', example: '丙午' },
            ganzhiMonth: { type: 'string', example: '丁酉' },
            ganzhiDay: { type: 'string', example: '戊申' },
            festivals: { type: 'array', items: { type: 'string' } },
            otherFestivals: { type: 'array', items: { type: 'string' } },
          },
          required: ['date', 'lunarYear', 'lunarMonth', 'lunarDay', 'monthZh', 'dayZh'],
        },
        LunarList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            items: { type: 'array', items: { $ref: '#/components/schemas/LunarInfo' } },
          },
        },
        SolarTerm: {
          type: 'object',
          properties: {
            date: { type: 'string', example: '2026-10-08' },
            name: { type: 'string', example: '寒露' },
          },
          required: ['date', 'name'],
        },
        SolarTermList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            items: { type: 'array', items: { $ref: '#/components/schemas/SolarTerm' } },
          },
        },
        CalendarDay: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            weekday: { type: 'string', example: 'Thursday' },
            weekdayZh: { type: 'string', example: '星期四' },
            dayType: { type: 'string', enum: ['work', 'rest', 'legal'] },
            isLegalHoliday: { type: 'boolean' },
            isObservedOff: { type: 'boolean' },
            isMakeupWork: { type: 'boolean' },
            holidayName: { type: 'string', nullable: true },
            payMultiplier: { type: 'number' },
            source: { type: 'string', enum: ['official', 'computed', 'manual'] },
            fromDatabase: {
              type: 'boolean',
              description: 'true=该年节假日数据来自数据库；false=规则引擎兜底推算。',
            },
            lunar: { $ref: '#/components/schemas/LunarInfo' },
            solarTerm: { type: 'string', nullable: true },
            festivals: { type: 'array', items: { type: 'string' } },
            otherFestivals: { type: 'array', items: { type: 'string' } },
          },
          required: ['date', 'dayType', 'lunar'],
        },
        CalendarResponse: {
          type: 'object',
          properties: {
            year: { type: 'integer' },
            month: { type: 'integer', nullable: true },
            days: { type: 'array', items: { $ref: '#/components/schemas/CalendarDay' } },
            solarTerms: { type: 'array', items: { $ref: '#/components/schemas/SolarTerm' } },
            fromDatabase: { type: 'boolean' },
          },
          required: ['year', 'days'],
        },
        CalendarDayDetail: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            day: { $ref: '#/components/schemas/CalendarDay' },
            almanac: { $ref: '#/components/schemas/AlmanacDetail' },
          },
          required: ['date', 'day', 'almanac'],
        },
        AlmanacDetail: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            yi: { type: 'array', items: { type: 'string' } },
            ji: { type: 'array', items: { type: 'string' } },
            jiShen: { type: 'array', items: { type: 'string' } },
            xiongSha: { type: 'array', items: { type: 'string' } },
            chong: { type: 'string', example: '冲虎煞南' },
            sha: { type: 'string', example: '南' },
            xiu: { type: 'string', example: '奎' },
            xiShen: { type: 'string', example: '东南' },
            fuShen: { type: 'string', example: '东北' },
            caiShen: { type: 'string', example: '正北' },
            pengZuGan: { type: 'string' },
            pengZuZhi: { type: 'string' },
            naYin: { type: 'string', example: '大驿土' },
            zhiXing: { type: 'string', example: '闭' },
            tianShen: { type: 'string', example: '白虎' },
            tianShenType: { type: 'string', example: '黑道' },
            tianShenLuck: { type: 'string', example: '凶' },
            festivals: { type: 'array', items: { type: 'string' } },
            otherFestivals: { type: 'array', items: { type: 'string' } },
          },
          required: ['date', 'yi', 'ji'],
        },
        AlmanacList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            items: { type: 'array', items: { $ref: '#/components/schemas/Almanac' } },
          },
        },
        Almanac: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            lunarYear: { type: 'string', nullable: true },
            lunarMonth: { type: 'integer', nullable: true },
            lunarDay: { type: 'integer', nullable: true },
            monthZh: { type: 'string', nullable: true },
            dayZh: { type: 'string', nullable: true },
            ganzhiYear: { type: 'string', nullable: true },
            ganzhiMonth: { type: 'string', nullable: true },
            ganzhiDay: { type: 'string', nullable: true },
            yi: { type: 'array', items: { type: 'string' } },
            ji: { type: 'array', items: { type: 'string' } },
            chong: { type: 'string', nullable: true },
            xingxiu: { type: 'string', nullable: true },
            jishen: { type: 'array', items: { type: 'string' } },
            xiongshen: { type: 'array', items: { type: 'string' } },
            caiShen: { type: 'string', nullable: true },
            xiShen: { type: 'string', nullable: true },
            fuShen: { type: 'string', nullable: true },
            pengzu: { type: 'object' },
            source: { type: 'string', enum: ['computed', 'manual'] },
          },
          required: ['date'],
        },
        HoroscopeItem: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            sign: { type: 'string' },
            nameZh: { type: 'string' },
            dateFrom: { type: 'string' },
            dateTo: { type: 'string' },
            element: { type: 'string' },
            scores: {
              type: 'object',
              properties: {
                overall: { type: 'integer' },
                love: { type: 'integer' },
                career: { type: 'integer' },
                wealth: { type: 'integer' },
                health: { type: 'integer' },
              },
            },
            text: { type: 'object' },
            luckyColor: { type: 'string', nullable: true },
            luckyNumber: { type: 'integer', nullable: true },
          },
          required: ['date', 'sign', 'scores'],
        },
        HoroscopeList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            items: { type: 'array', items: { $ref: '#/components/schemas/HoroscopeItem' } },
          },
        },
        ZodiacSign: {
          type: 'object',
          properties: {
            sign: { type: 'string' },
            nameZh: { type: 'string' },
            nameEn: { type: 'string' },
            dateFrom: { type: 'string' },
            dateTo: { type: 'string' },
            element: { type: 'string' },
          },
          required: ['sign', 'nameZh'],
        },
        ZodiacSignList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            items: { type: 'array', items: { $ref: '#/components/schemas/ZodiacSign' } },
          },
        },
        HolidayRange: {
          type: 'object',
          properties: {
            name: { type: 'string', example: '国庆节' },
            start: { type: 'string', example: '2026-10-01' },
            end: { type: 'string', example: '2026-10-07' },
            days: { type: 'integer', example: 7 },
            hasMakeupWork: { type: 'boolean' },
          },
          required: ['name', 'start', 'end', 'days'],
        },
        HolidayRangeList: {
          type: 'object',
          properties: {
            year: { type: 'integer' },
            holidays: { type: 'array', items: { $ref: '#/components/schemas/HolidayRange' } },
            makeupWorkDays: { type: 'array', items: { type: 'string' } },
            fromDatabase: { type: 'boolean' },
          },
          required: ['year', 'holidays'],
        },
        HolidaysMeta: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            nameZh: { type: 'string' },
            nameEn: { type: 'string', nullable: true },
            description: { type: 'string', nullable: true },
            origin: { type: 'string', nullable: true },
            customs: { type: 'array', items: { type: 'string' } },
            taboos: { type: 'array', items: { type: 'string' } },
            food: { type: 'string', nullable: true },
            greeting: { type: 'string', nullable: true },
          },
          required: ['id', 'nameZh'],
        },
        HolidaysMetaList: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            items: { type: 'array', items: { $ref: '#/components/schemas/HolidaysMeta' } },
          },
        },
        PayInput: {
          type: 'object',
          properties: {
            startDate: { type: 'string', example: '2026-10-01' },
            endDate: { type: 'string', example: '2026-10-07' },
            baseSalary: { type: 'number', example: 10000 },
            salaryPeriod: { type: 'string', enum: ['monthly', 'daily', 'hourly'] },
          },
          required: ['startDate', 'endDate', 'baseSalary', 'salaryPeriod'],
        },
        PayResult: {
          type: 'object',
          properties: {
            summary: { type: 'object' },
            breakdown: { type: 'array', items: { type: 'object' } },
            rulesApplied: { type: 'array', items: { type: 'string' } },
          },
        },
        StatutoryRetirement: {
          type: 'object',
          properties: {
            gender: { type: 'string', enum: ['male', 'female50', 'female55'] },
            originalAgeMonths: { type: 'integer', description: '原法定退休年龄（月）。' },
            retirementAgeMonths: { type: 'integer', description: '改革后法定退休年龄（月）。' },
            delayMonths: { type: 'integer', description: '延迟月数。' },
            retirementYear: { type: 'integer' },
            retirementMonth: { type: 'integer' },
            retirementAge: { type: 'number', description: '法定退休年龄（含小数）。' },
            policyLabel: { type: 'string', description: '所适用的延迟退休政策分组。' },
          },
          required: ['retirementYear', 'retirementMonth', 'retirementAge'],
        },
        PensionInput: {
          type: 'object',
          properties: {
            gender: { type: 'string', enum: ['male', 'female50', 'female55'] },
            birthYear: { type: 'integer' },
            birthMonth: { type: 'integer', minimum: 1, maximum: 12 },
            startYear: { type: 'integer', description: '参加工作（开始缴费）年。' },
            startMonth: { type: 'integer', minimum: 1, maximum: 12 },
            retirementYear: { type: 'integer', description: '实际退休年，不填取法定退休年。' },
            retirementMonth: { type: 'integer', description: '实际退休月，不填取法定退休月。' },
            contributionBase: { type: 'number', description: '月缴费基数（元）。' },
            wageBase: { type: 'number', description: '退休时当地计发基数（元/月）。' },
            contributionIndex: { type: 'number', description: '平均缴费工资指数（0.6–3）。' },
            accountRate: { type: 'number', description: '个人账户记账利率（%）。' },
            deemedYears: { type: 'number', description: '视同缴费年限（年），用于过渡性养老金。' },
            indexedWage: { type: 'number', description: '本人指数化平均缴费工资。' },
          },
          required: [
            'gender',
            'birthYear',
            'birthMonth',
            'startYear',
            'startMonth',
            'contributionBase',
            'wageBase',
            'contributionIndex',
            'accountRate',
          ],
        },
        PensionResult: {
          type: 'object',
          properties: {
            statutory: { $ref: '#/components/schemas/StatutoryRetirement' },
            retirementYear: { type: 'integer' },
            retirementMonth: { type: 'integer' },
            contributionYears: { type: 'number', description: '缴费年限（年）。' },
            retirementMonths: { type: 'integer', description: '计发月数。' },
            accountBalance: { type: 'number', description: '退休时个人账户储存额（元）。' },
            basePension: { type: 'number', description: '基础养老金（元/月）。' },
            accountPension: { type: 'number', description: '个人账户养老金（元/月）。' },
            transitionalPension: { type: 'number', description: '过渡性养老金（元/月）。' },
            totalMonthly: { type: 'number', description: '月养老金合计（元）。' },
            totalAnnual: { type: 'number', description: '年养老金合计（元）。' },
            replacementRate: { type: 'number', description: '养老金替代率。' },
            minContributionYears: { type: 'number', description: '当年适用的最低缴费年限。' },
            meetsMinimum: { type: 'boolean' },
            rules: { type: 'array', items: { type: 'string' } },
          },
          required: ['totalMonthly', 'totalAnnual', 'replacementRate', 'rules'],
        },
        LeadInput: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 60 },
            email: { type: 'string', format: 'email' },
            company: { type: 'string', nullable: true },
            phone: { type: 'string', nullable: true },
            companySize: { type: 'string', nullable: true },
            plan: { type: 'string', nullable: true },
            message: { type: 'string', maxLength: 2000 },
          },
          required: ['name', 'email', 'message'],
        },
        LeadReceipt: {
          type: 'object',
          properties: {
            id: { type: 'string', nullable: true },
            received: { type: 'boolean' },
          },
          required: ['received'],
        },
        LeadList: {
          type: 'object',
          properties: {
            count: { type: 'integer' },
            leads: { type: 'array', items: { type: 'object' } },
          },
        },
        ScheduleInput: {
          type: 'object',
          properties: {
            month: { type: 'string', description: '排班月份 YYYY-MM。' },
            staff: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  role: { type: 'string' },
                  unavailableDates: { type: 'array', items: { type: 'string' } },
                  weeklyRestDays: { type: 'array', items: { type: 'integer' } },
                  maxConsecutiveDays: { type: 'integer' },
                  maxWorkDaysPerMonth: { type: 'integer' },
                  availableShifts: { type: 'array', items: { type: 'string' } },
                },
                required: ['id', 'name'],
              },
            },
            shifts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  start: { type: 'string' },
                  end: { type: 'string' },
                },
                required: ['id', 'name'],
              },
            },
            constraints: { type: 'object' },
          },
          required: ['month', 'staff', 'shifts'],
        },
        ScheduleResult: {
          type: 'object',
          properties: {
            assignments: { type: 'array', items: { type: 'object' } },
            summary: { type: 'array', items: { type: 'object' } },
            shortages: { type: 'array', items: { type: 'object' } },
            violations: { type: 'array', items: { type: 'object' } },
            warnings: { type: 'array', items: { type: 'string' } },
          },
          required: ['assignments', 'summary'],
        },
        TimetableInput: {
          type: 'object',
          properties: {
            startDate: { type: 'string' },
            endDate: { type: 'string' },
            weekdays: { type: 'array', items: { type: 'integer' } },
            periods: { type: 'array', items: { type: 'object' } },
            classes: { type: 'array', items: { type: 'object' } },
            teachers: { type: 'array', items: { type: 'object' } },
            noClassDates: { type: 'array', items: { type: 'string' } },
            maxPeriodsPerDay: { type: 'integer' },
          },
          required: ['startDate', 'endDate', 'weekdays', 'periods', 'classes'],
        },
        TimetableResult: {
          type: 'object',
          properties: {
            grid: { type: 'object' },
            scheduled: { type: 'object' },
            required: { type: 'object' },
            issues: { type: 'array', items: { type: 'object' } },
            stats: { type: 'object' },
          },
          required: ['grid', 'stats'],
        },
        Curriculum: {
          type: 'object',
          properties: {
            subjects: { type: 'array', items: { type: 'object' } },
            weeklyTotals: { type: 'object' },
            sources: { type: 'array', items: { type: 'object' } },
          },
          required: ['subjects'],
        },
        SubjectSelectionInput: {
          type: 'object',
          properties: {
            mode: { type: 'string', enum: ['3+3', '3+1+2'] },
            firstChoice: { type: 'string', enum: ['physics', 'history'] },
            subjects: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  subjectId: { type: 'string' },
                  exams: { type: 'array', items: { type: 'object' } },
                  candidateCount: { type: 'integer' },
                },
                required: ['subjectId'],
              },
            },
            rankStrategy: { type: 'string', enum: ['best', 'latest'] },
            defaultCandidateCount: { type: 'integer' },
            bazi: { type: 'object' },
          },
          required: ['mode'],
        },
        SubjectCombination: {
          type: 'object',
          properties: {
            subjects: { type: 'array', items: { type: 'string' } },
            label: { type: 'string' },
            openGroups: { type: 'array', items: { type: 'string' } },
            blockedGroups: { type: 'array', items: { type: 'string' } },
            coverage: { type: 'number', description: '专业覆盖率 0–1。' },
            advantage: { type: 'number', description: '学科优势 0–1。' },
            score: { type: 'number', description: '综合得分 0–1。' },
            mysticalScore: { type: 'number', nullable: true, description: '命理倾向（文化参考，不计入 score）。' },
            mysticalMatches: { type: 'array', items: { type: 'string' } },
            notes: { type: 'array', items: { type: 'string' } },
          },
          required: ['subjects', 'label', 'coverage', 'score'],
        },
        SubjectRecommendation: {
          type: 'object',
          properties: {
            mode: { type: 'string' },
            combinations: { type: 'array', items: { $ref: '#/components/schemas/SubjectCombination' } },
            subjectAnalysis: { type: 'array', items: { type: 'object' } },
            bazi: { type: 'object', nullable: true },
            notes: { type: 'array', items: { type: 'string' } },
          },
          required: ['combinations'],
        },
        SubjectRequirements: {
          type: 'object',
          properties: {
            subjects: { type: 'array', items: { type: 'object' } },
            subjectNames: { type: 'object' },
            candidateCounts: { type: 'object' },
          },
          required: ['subjects'],
        },
        Bazi: {
          type: 'object',
          properties: {
            date: { type: 'string' },
            birthHour: { type: 'integer', nullable: true },
            pillars: { type: 'string', description: '四柱，如「丙午 丁酉 戊申 丙辰」。' },
            detail: { type: 'array', items: { type: 'object' } },
            elementCounts: { type: 'object' },
            weakest: { type: 'array', items: { type: 'string' } },
            strongest: { type: 'string' },
            boundaryNote: { type: 'string' },
          },
          required: ['pillars'],
        },
        HolidayStatusList: {          type: 'object',
          properties: {
            years: { type: 'array', items: { type: 'object' } },
          },
          required: ['years'],
        },
        HolidayRefreshResult: {
          type: 'object',
          properties: {
            year: { type: 'integer' },
            sourceUrl: { type: 'string', nullable: true },
            holidays: { type: 'array', items: { type: 'object' } },
            makeupWork: { type: 'array', items: { type: 'string' } },
            daysWritten: { type: 'integer' },
          },
          required: ['year', 'daysWritten'],
        },
        ExportResponse: {
          type: 'object',
          properties: {
            from: { type: 'string' },
            to: { type: 'string' },
            count: { type: 'integer' },
            days: { type: 'array', items: { $ref: '#/components/schemas/CalendarDay' } },
          },
          required: ['from', 'to', 'count', 'days'],
        },
      },
    },
    paths,
  };
}
