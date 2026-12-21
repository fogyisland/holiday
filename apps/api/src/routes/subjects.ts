import type { FastifyInstance } from 'fastify';
import { baziQuerySchema, subjectSelectionSchema } from '../schemas/subjects.js';
import {
  MAJOR_GROUPS,
  recommendSubjects,
  SUBJECT_NAMES,
  REQUIREMENTS_VERSION,
  REQUIREMENTS_SOURCE,
  REQUIREMENTS_NOTE,
  candidateCombinations,
} from '@holiday/shared/subjects';
import { calculateBazi, formatBazi, ELEMENT_NAMES } from '@holiday/shared/bazi';

/**
 * 高中选科推荐端点。
 *
 * | 端点 | 用途 |
 * |------|------|
 * | `POST /api/v1/subjects/recommend` | 按考试分数/位次推荐选科组合 |
 * | `GET /api/v1/subjects/requirements` | 专业大类与选科要求对照表 |
 * | `GET /api/v1/bazi` | 按出生日期时间排八字 |
 *
 * 公开可用。八字部分属于传统文化，响应里明确标注"仅供娱乐参考"。
 */
export default async function subjectRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/v1/subjects/recommend', async (req, reply) => {
    const parsed = subjectSelectionSchema.safeParse(req.body);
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

    if (input.mode === '3+1+2' && !input.firstChoice) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_BODY',
          message: '3+1+2 模式需要指定首选科目（物理或历史）',
          requestId: req.id,
        },
      });
    }

    const result = recommendSubjects(input);
    reply.header('Cache-Control', 'no-store');
    return {
      data: result,
      meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
    };
  });

  app.get('/api/v1/subjects/requirements', async () => ({
    data: {
      version: REQUIREMENTS_VERSION,
      source: REQUIREMENTS_SOURCE,
      note: REQUIREMENTS_NOTE,
      subjects: MAJOR_GROUPS.map((group) => ({
        id: group.id,
        name: group.name,
        discipline: group.discipline,
        /** 3+3 模式的要求。 */
        required: group.p3.required,
        anyOf: group.p3.anyOf,
        forbidden: group.p3.forbidden,
        /** 3+1+2 模式的要求（缺省表示按 3+3 推导）。 */
        p312: group.p312 ?? null,
        weight: group.weight,
        careers: group.careers ?? null,
      })),
      subjectNames: SUBJECT_NAMES,
      /** 各模式的候选组合数量。 */
      candidateCounts: {
        '3+3': candidateCombinations('3+3').length,
        '3+1+2': candidateCombinations('3+1+2').length,
      },
    },
    meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
  }));

  app.get('/api/v1/bazi', async (req, reply) => {
    const parsed = baziQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? '参数无效',
          requestId: req.id,
        },
      });
    }
    const { date, hour } = parsed.data;
    try {
      const bazi = calculateBazi(date, hour ?? null);
      return {
        data: {
          date: bazi.date,
          birthHour: bazi.birthHour,
          pillars: formatBazi(bazi),
          detail: [
            { name: '年柱', stem: bazi.year.stem, branch: bazi.year.branch },
            { name: '月柱', stem: bazi.month.stem, branch: bazi.month.branch },
            { name: '日柱', stem: bazi.day.stem, branch: bazi.day.branch },
            { name: '时柱', stem: bazi.hour.stem, branch: bazi.hour.branch },
          ],
          elementCounts: bazi.elementCounts,
          elementNames: ELEMENT_NAMES,
          weakest: bazi.weakest,
          strongest: bazi.strongest,
          boundaryNote: bazi.boundaryNote,
        },
        meta: { source: 'computed' as const, generatedAt: new Date().toISOString() },
      };
    } catch (err) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DATE',
          message: err instanceof Error ? err.message : '日期无效',
          requestId: req.id,
        },
      });
    }
  });
}
