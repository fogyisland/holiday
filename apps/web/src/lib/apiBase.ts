/**
 * API 基址（服务端取数用）。
 *
 * 单独成文件是因为它有**两个**消费者：服务端取数（`lib/api.ts`）和
 * 同源代理（`app/api/v1/[...path]/route.ts`）。两处各写一份的话，
 * 改了一处忘了另一处，症状是「页面上数据不对、但直接打 API 是对的」。
 *
 * ## 为什么不能由 next.config.js 的 `env` 段注入
 *
 * `next.config.js` 的 `env` 段会把值**在构建期内联进产物**，
 * `process.env.API_BASE_URL` 读到的从此永远是「构建那台机器上的值」。
 * 而 API 基址是**请求期**才需要知道的东西——部署时常会改端口
 * （`PORT=8080 ./scripts/api.sh`），此时构建期写死的 `127.0.0.1:3856`
 * 会指向一个根本不存在的服务。
 *
 * 症状极具迷惑性：页面不报错，而是把「取不到数」当成「没有这条数据」，
 * 于是 `/calendar/2026`、`/almanac/2026-12-21`、`/horoscope/leo`
 * 统统返回 404 —— 站点看起来活着，内容却全空了。
 *
 * 所以这里**不**从 `env` 段取值，改为运行时从 `API_BASE_URL` / `PORT` / `HOST`
 * 推导。
 *
 * ## 为什么兜底端口是字面量
 *
 * 本文件会被**客户端**组件间接引入（`lib/api.ts` → `components/calculator/PayForm.tsx`），
 * 所以它不能 import 读 `package.json` 的 `@holiday/shared/port`（那是 Node-only 的，
 * 会把 `node:fs` 打进客户端包，构建直接失败）。
 *
 * 兜底值与仓库根 `package.json` 的 `config.port` 的一致性由
 * `apps/web/test/port.test.ts` 断言守护——与 `next.config.js` 用同一套办法。
 */

/**
 * 站点侧的默认 API 端口兜底。
 *
 * 与根 `package.json` 的 `config.port` 一致；`test/port.test.ts` 会断言两者相等，
 * 改端口时不会漏。
 */
export const DEFAULT_API_PORT = 3856;

/** 去掉结尾多余的斜杠，避免拼出 `http://host:port//api/v1/...`。 */
function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/**
 * 运行时推导 API 基址。
 *
 * 优先级：`API_BASE_URL`（显式覆盖） → `PORT`/`HOST` → 默认端口。
 *
 * `HOST` 若是 `0.0.0.0`（监听所有网卡）不能直接拿来连，
 * 回环地址 `127.0.0.1` 才是能真正连上的那个。
 *
 * 参数用 `Record<string, string | undefined>` 而不是 `NodeJS.ProcessEnv`：
 * 后者带一堆具名的可选属性，传对象字面量会被 excess property check 拦下。
 */
export function resolveApiBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.API_BASE_URL?.trim();
  if (configured) return stripTrailingSlash(configured);

  const port = env.PORT?.trim() || String(DEFAULT_API_PORT);
  const rawHost = env.HOST?.trim();
  const host = !rawHost || rawHost === '0.0.0.0' || rawHost === '::' ? '127.0.0.1' : rawHost;
  return `http://${host}:${port}`;
}

/**
 * API 基址常量。
 *
 * 模块加载时求值一次即可：服务进程的 `PORT`/`HOST` 在启动后不会变，
 * 而 Next 的服务端模块是长驻的。
 */
export const API_BASE_URL = resolveApiBaseUrl();
