import type { FastifyInstance } from 'fastify';
import type { DataStore } from '@holiday/db';

/**
 * 健康检查。
 *
 * 分成两个探针，因为它们的语义完全不同：
 *
 * - `/api/v1/health`（**存活** liveness）：只证明进程还在跑，不碰数据库。
 *   负载均衡与 systemd 用它判断「要不要把这个进程杀掉重启」——
 *   数据库抖一下就把进程杀掉只会让故障更糟。
 * - `/api/v1/health/ready`（**就绪** readiness）：真的查一次数据库。
 *   数据库挂了就返回 503，让负载均衡把流量摘走，而不是继续把请求
 *   打到一个查不了库的实例上。
 *
 * 过去只有一个 `/health`，恒返回 `ok` —— 数据库挂了探针也是绿的，
 * 监控完全看不出问题。
 */
const READY_TIMEOUT_MS = 2000;

export default async function healthRoutes(
  app: FastifyInstance,
  opts: { db: DataStore },
): Promise<void> {
  const { db } = opts;

  /** 存活探针：不碰数据库。 */
  app.get('/api/v1/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  /** 就绪探针：查一次数据库；超时或失败返回 503。 */
  app.get('/api/v1/health/ready', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    const startedAt = Date.now();
    try {
      // 读写一个真实存在的表，确认连接池与查询链路都是通的。
      await Promise.race([
        db.getSystemSettings(),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('数据库探测超时')), READY_TIMEOUT_MS).unref?.();
        }),
      ]);
      return {
        status: 'ready',
        database: 'ok',
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      req.log.error({ err }, '就绪探针失败：数据库不可用');
      return reply.status(503).send({
        error: {
          code: 'NOT_READY',
          message: '数据库不可用，服务暂未就绪',
          requestId: req.id,
        },
      });
    }
  });
}
