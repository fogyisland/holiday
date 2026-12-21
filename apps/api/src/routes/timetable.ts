import type { FastifyInstance } from 'fastify';
import { timetableInputSchema, TIMETABLE_MAX_DAYS } from '../schemas/timetable.js';
import {
  ALL_SUBJECTS,
  generateTimetable,
  subjectsOfStage,
  weeklyTotalForGrade,
} from '@holiday/shared/timetable';
import { LOCAL_ORIGIN } from '@holiday/shared/port';

/**
 * 排课端点。
 *
 * | 端点 | 用途 |
 * |------|------|
 * | `POST /api/v1/timetable/generate` | 按学期生成课表 |
 * | `GET /api/v1/timetable/curriculum` | 课程目录（小学→高中）与周课时参考值 |
 *
 * 课程数据的依据写在 `packages/shared/src/timetable.ts` 的文件头：
 * 义务教育用《义务教育课程方案和课程标准（2022年版）》（教材〔2022〕2 号），
 * 高中用《普通高中课程方案（2017年版2020年修订）》。
 */
export default async function timetableRoutes(app: FastifyInstance): Promise<void> {
  /**
   * 排课是**纯计算**端点：一次请求的耗时与「课时数 × 槽位数」成正比。
   *
   * 所以它有自己的限流档（比普通 API 严得多），并且参数里有硬上限
   * （见 `schemas/timetable.ts`）。两者缺一不可：限流挡单 IP，
   * 参数上限挡「把上限参数一次性喂满」。
   */
  app.post(
    '/api/v1/timetable/generate',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = timetableInputSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_BODY',
            message: parsed.error.issues[0]?.message ?? '参数无效',
            requestId: req.id,
          },
        });
      }
      const input = parsed.data;

      if (input.endDate < input.startDate) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_RANGE',
            message: '学期结束日期不能早于开始日期',
            requestId: req.id,
          },
        });
      }

      // 学期跨度上限：教学日数量直接决定槽位数量，也就决定了计算量。
      const spanDays =
        Math.round(
          (Date.parse(`${input.endDate}T00:00:00Z`) -
            Date.parse(`${input.startDate}T00:00:00Z`)) /
            86_400_000,
        ) + 1;
      if (spanDays > TIMETABLE_MAX_DAYS) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_RANGE',
            message: `学期跨度最多 ${TIMETABLE_MAX_DAYS} 天（当前 ${spanDays} 天）`,
            requestId: req.id,
          },
        });
      }

      // 没给节次表就按「上午 4 节、下午 4 节」生成——大多数学校就是这个结构。
      const periods =
        input.periods ??
        Array.from({ length: input.periodsPerDay ?? 8 }, (_, i) => ({
          index: i + 1,
          label: `第${i + 1}节`,
          slot: (i < 4 ? 'morning' : i < 7 ? 'afternoon' : 'evening') as
            | 'morning'
            | 'afternoon'
            | 'evening',
        }));

      const result = generateTimetable({
        startDate: input.startDate,
        endDate: input.endDate,
        weekdays: input.weekdays,
        periods,
        classes: input.classes,
        teachers: input.teachers,
        noClassDates: input.noClassDates,
        maxPeriodsPerDay: input.maxPeriodsPerDay ?? periods.length,
        allowConsecutiveSameSubject: input.allowConsecutiveSameSubject,
        maxConsecutiveSameSubject: input.maxConsecutiveSameSubject,
      });
      reply.header('Cache-Control', 'no-store');
      return {
        data: result,
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    },
  );

  app.get('/api/v1/timetable/curriculum', async (req, reply) => {
    const query = req.query as { stage?: string };
    const stage = query.stage;
    const subjects =
      stage === 'primary' || stage === 'junior' || stage === 'senior'
        ? subjectsOfStage(stage)
        : ALL_SUBJECTS;

    const response = {
      data: {
        subjects,
        /** 学段每周总课时（教学时间框架）。 */
        weeklyTotals: {
          '小学一至二年级': weeklyTotalForGrade(1),
          '小学三至六年级': weeklyTotalForGrade(4),
          '初中七至九年级': weeklyTotalForGrade(8),
        },
        sources: [
          {
            name: '义务教育课程方案和课程标准（2022年版）',
            document: '教材〔2022〕2号',
            url: 'http://www.moe.gov.cn/srcsite/A26/s8001/202204/t20220420_619921.html',
          },
          {
            name: '普通高中课程方案（2017年版2020年修订）',
            document: '教育部',
            url: 'http://www.moe.gov.cn/',
          },
        ],
      },
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
    reply.header('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return response;
  });
}
