import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { existsSync } from 'node:fs';

/**
 * 把 Next.js 站点**嵌入同一个进程**，与 API 共用 :3000。
 *
 * 为什么要这么绕：站点的 HTML 是 Next 渲染的，接口是 Fastify 提供的，
 * 而对外只应该有一个端口。三种做法：
 *
 * 1. 两个进程 + 反代（Nginx / Fastify 代理）：要记两个内部端口；
 * 2. 把 API 改写成 Next 的 Route Handler：等于放弃 Fastify 的
 *    插件体系（限流、CORS、ETag、schema 校验），改动面巨大；
 * 3. **同一进程内跑 Next 的请求处理器**（本文件）：Fastify 在 :3000
 *    监听，`/api/v1/*` 走原生路由，其余路径转交 Next 的 handler。
 *
 * 采用第 3 种：对外**只有一个端口**，内部也不需要第二个服务。
 * Next 的 `next()` + `getRequestHandler()` 是官方支持的自定义服务器用法，
 * 站点仍然按原来的方式构建（`next build`）、仍然可以用 `next dev` 调试。
 */
export interface NextSiteOptions {
  /** 站点目录，默认 `apps/web`。 */
  dir: string;
  /** 开发模式（默认 false）。 */
  dev?: boolean;
  /** 站点构建目录不存在时是否直接抛错。默认 false——API 应当能独立启动。 */
  required?: boolean;
}

/** Next.js 应用实例的最小形状。 */
type NextServerLike = {
  prepare(): Promise<void>;
  getRequestHandler(): (req: unknown, res: unknown) => Promise<void>;
};

/** 需要转交给 Next 的方法。 */
const DELEGATED_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/**
 * 这个路径该不该转交给 Next？
 *
 * `/api/` 前缀**不能**转交：站点里有一个 `/api/v1/[...path]` 代理路由，
 * 它会把请求转发回 API。若把 `/api/v1/xxx` 转给 Next，Next 又转回 API，
 * 就成了死循环。
 *
 * 导出成独立函数是为了能直接断言这条规则——它一旦破掉就是线上挂起。
 */
export function shouldDelegateToNext(path: string): boolean {
  return !path.startsWith('/api/');
}

/**
 * 在当前进程里启动 Next，并把非 API 路径转交给它。
 *
 * 站点构建产物缺失时**不抛错**，只记一条警告：API 应该能独立跑起来
 * （比如只部署 API，或站点还没构建）。
 */
export async function registerNextSite(
  app: FastifyInstance,
  opts: NextSiteOptions,
): Promise<void> {
  const dir = opts.dir;
  const buildId = `${dir}/.next/BUILD_ID`;

  if (!existsSync(buildId)) {
    const message = `未找到站点构建产物（${buildId}），本次只启动 API。`;
    if (opts.required) {
      throw new Error(`${message} 请先运行 npm run build --workspace @holiday/web`);
    }
    app.log.warn(message);
    return;
  }

  const { default: createNextServer } = (await import('next')) as unknown as {
    default?: (options: { dev: boolean; dir: string }) => NextServerLike;
  };
  const createNextServerFn = createNextServer;
  if (typeof createNextServerFn !== 'function') {
    throw new Error('无法加载 Next.js：default 导出不是函数');
  }

  let nextApp: NextServerLike;
  try {
    nextApp = createNextServerFn({ dev: opts.dev ?? false, dir });
    await nextApp.prepare();
  } catch (err) {
    // 站点没构建好（或正在被重建）不该让 API 一起起不来——
    // 退化成"只提供 API"模式，并给出明确的提示。
    const message = err instanceof Error ? err.message : String(err);
    if (opts.required) {
      throw new Error(`站点启动失败：${message}`);
    }
    app.log.warn(`站点未挂载（${message}）——本次只提供 API。`);
    return;
  }
  const handle = nextApp.getRequestHandler();

  app.route({
    method: [...DELEGATED_METHODS],
    url: '/*',
    handler: (req: FastifyRequest, reply: FastifyReply) => {
      if (!shouldDelegateToNext(req.url)) {
        // Fastify 没有匹配的 API 路由 → 直接 404，绝不转交（见函数注释）。
        return reply.status(404).send({
          error: {
            code: 'NOT_FOUND',
            message: '接口不存在',
            requestId: req.id,
          },
        });
      }
      // Next 直接往原始 socket 上写响应，Fastify 不再序列化。
      return handle(req.raw, reply.raw) as unknown as Promise<FastifyReply>;
    },
  });

  app.log.info(`站点已挂载到本进程（dir=${dir}）`);
}
