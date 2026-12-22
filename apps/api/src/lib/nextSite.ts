import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { existsSync } from 'node:fs';
import type { InitState } from './initState.js';
import { applySecurityHeadersToRaw } from './securityHeaders.js';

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
  /** 初始化门禁：未初始化时页面统一跳转 `/init`，初始化后锁定 `/init`。 */
  initState?: InitState;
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
 * 初始化门禁需要放行的静态资源。
 *
 * **精确匹配**而不是前缀匹配：过去用 `pathname.startsWith('/icon')`，
 * 于是 `/iconanything` 也会被放行 —— 白名单式的判断一旦放宽，
 * 就等于给未初始化的部署留了一条绕过门禁的路。
 *
 * 覆盖的是 Next 的 metadata 路由与常见图标：`app/icon.png` → `/icon.png`、
 * `app/favicon.ico` → `/favicon.ico`、`app/robots.ts` → `/robots.txt`、
 * `app/sitemap.ts` → `/sitemap.xml`。
 */
const STATIC_ASSET_PATHS = new Set([
  '/favicon.ico',
  '/icon',
  '/icon.png',
  '/icon.svg',
  '/apple-icon.png',
  '/apple-icon.svg',
  '/opengraph-image',
  '/manifest.webmanifest',
  '/robots.txt',
  '/sitemap.xml',
]);

/** 初始化门禁需要放行的静态资源前缀——否则 `/init` 页面的脚本与样式都加载不出来。 */
function isStaticAsset(pathname: string): boolean {
  if (pathname.startsWith('/_next/')) return true;
  return STATIC_ASSET_PATHS.has(pathname);
}

/**
 * 初始化门禁的跳转目标：
 * - 未初始化时，除 `/init` 与静态资源外的页面全部跳转 `/init`；
 * - 已初始化后，`/init` 被锁定，访问它跳转回默认首页 `/`。
 * 返回 null 表示放行。
 */
export function initGateRedirect(pathname: string, initialized: boolean): string | null {
  if (isStaticAsset(pathname)) return null;
  if (!initialized) {
    return pathname === '/init' ? null : '/init';
  }
  return pathname === '/init' ? '/' : null;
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
    handler: async (req: FastifyRequest, reply: FastifyReply) => {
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
      if (opts.initState) {
        const pathname = req.url.split('?')[0] ?? '/';
        // 静态资源**先判**：它跟初始化状态无关。
        // 顺序反过来的话，每个 `/_next/**` 请求都会先 await 一次
        // `isInitialized()`（两次数据库往返）—— 未初始化窗口期里，
        // 刷静态资源就能把数据库连接池打满，反而把用户挡在 `/init` 门外。
        if (!isStaticAsset(pathname)) {
          const method = req.method.toUpperCase();
          // 非 GET/HEAD 不能用 302 跳转：302 会让浏览器把 POST 降级成 GET
          // 并丢掉请求体，Server Action 的语义直接被破坏。
          if (method !== 'GET' && method !== 'HEAD') {
            reply.header('Cache-Control', 'no-store');
            reply.header('Retry-After', '5');
            return reply.status(503).send({
              error: {
                code: 'NOT_INITIALIZED',
                message: '系统尚未完成初始化，请先访问 /init 完成初始化后再试。',
                requestId: req.id,
              },
            });
          }
          const target = initGateRedirect(pathname, await opts.initState.isInitialized());
          if (target !== null) {
            reply.header('Cache-Control', 'no-store');
            return reply.redirect(target, 302);
          }
        }
      }
      // 安全响应头：Next 直接往原始 socket 上写响应，Fastify 的 reply.header
      // 到不了那条响应上 —— 必须在交给 Next 之前直接写到 raw 上。
      applySecurityHeadersToRaw(reply.raw, req.protocol === 'https');
      // Next 直接往原始 socket 上写响应，Fastify 不再序列化。
      return handle(req.raw, reply.raw) as unknown as Promise<FastifyReply>;
    },
  });

  app.log.info(`站点已挂载到本进程（dir=${dir}）`);
}
