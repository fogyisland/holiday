/**
 * 限流档位与分桶规则。
 *
 * 单独成文件是因为**后台接口也要用这些数字**
 * （`/admin/system-info` 会把当前生效的额度显示出来），
 * 而放在 `server.ts` 里会造成 `routes/admin.ts` ↔ `server.ts` 的循环依赖。
 */

/** 匿名调用 API 的频次上限（次/分钟）。 */
export const ANONYMOUS_RATE_LIMIT = 120;

/** 带有效 Key 的调用上限（次/分钟）。 */
export const KEYED_RATE_LIMIT = 600;

/** 站点页面与静态资源的频次上限——比 API 宽松得多。 */
export const SITE_RATE_LIMIT = 600;

/**
 * MCP 的频次上限（次/分钟）。
 *
 * 为什么必须单独一档、而且比 API 还严：
 *
 * 1. **限流桶必须与页面分开**。`/mcp` 不以 `/api/` 开头，过去会落进「站点」桶
 *    （600/分），而站点桶的键是 `site:ip:<ip>`——**页面与 MCP 共用一个桶**。
 *    实测：720 次匿名 `POST /mcp` 就能让 `/`、`/robots.txt`、`/sitemap.xml`
 *    整整一分钟全部 429。未认证的一分钟全站 DoS，只要 720 个请求。
 * 2. **MCP 的工具更重**。`generate_timetable` / `generate_shift_schedule`
 *    是纯计算型工具，单次开销比读接口大一个量级。
 */
export const MCP_RATE_LIMIT = 30;

/** 请求属于哪一类限流桶。 */
export type RateLimitClass = 'api' | 'mcp' | 'site';

/**
 * 按路径归类。
 *
 * `/mcp` 必须**单独**归类，不能落进站点桶——理由见 `MCP_RATE_LIMIT` 的注释。
 */
export function classifyRateLimit(url: string): RateLimitClass {
  // `/api/v1/...` 与 `/api`（无斜杠）都是 API 路径。
  // 漏掉后者的话，它会落进「站点」桶（600/分），比 API 的 120/分宽 5 倍。
  if (url === '/api' || url.startsWith('/api/')) return 'api';
  // `/mcp` 与 `/mcp?xxx=...` 都算 MCP；`/mcpfoo` 不算。
  if (url === '/mcp' || url.startsWith('/mcp?') || url.startsWith('/mcp/')) return 'mcp';
  return 'site';
}
