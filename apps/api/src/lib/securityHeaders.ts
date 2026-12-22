import type { ServerResponse } from 'node:http';

/**
 * 安全响应头。
 *
 * 这些头过去**一个都没有**：
 * - 缺 `X-Content-Type-Options` → 浏览器可能把 JSON 猜成 HTML 执行；
 * - 缺 `X-Frame-Options` / `frame-ancestors` → 站点可被任意站点 iframe 嵌套（点击劫持）；
 * - 缺 `Content-Security-Policy` → 一旦有注入点，脚本可以任意加载外部资源；
 * - 缺 `Referrer-Policy` → 跨站跳转时把完整 URL（可能含查询参数）带给第三方；
 * - 缺 `Strict-Transport-Security` → HTTPS 部署仍可能被降级到 HTTP。
 *
 * ## CSP 为什么允许 `'unsafe-inline'`
 *
 * Next.js 的 RSC 载荷与主题 CSS 是**内联**写进 HTML 的（`self.__next_f.push(...)`、
 * 内联的 `--season-*` 变量）。不放开 inline，页面会直接白屏。
 * 这不是理想状态，但「除 script/style 外全部收紧」已经挡住了外部脚本加载、
 * iframe 嵌套、表单外发与 object 嵌入——比完全没有 CSP 强得多。
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'DENY'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'],
  ['Content-Security-Policy', CSP],
];

const HSTS = 'max-age=31536000; includeSubDomains';

/** 给 Fastify 的 reply 设置安全头（API 响应与重定向）。 */
export function applySecurityHeadersToReply(
  reply: { header(name: string, value: string): unknown },
  isHttps: boolean,
): void {
  for (const [name, value] of SECURITY_HEADERS) reply.header(name, value);
  if (isHttps) reply.header('Strict-Transport-Security', HSTS);
}

/**
 * 给原始 ServerResponse 设置安全头。
 *
 * 站点页面是由 Next 直接写 `reply.raw` 的，Fastify 的 `reply.header` 不会
 * 落到那条响应上 —— 所以必须在交给 Next 之前直接写到 raw 上。
 */
export function applySecurityHeadersToRaw(res: ServerResponse, isHttps: boolean): void {
  for (const [name, value] of SECURITY_HEADERS) {
    if (!res.hasHeader?.(name)) res.setHeader(name, value);
  }
  if (isHttps && !res.hasHeader?.('Strict-Transport-Security')) {
    res.setHeader('Strict-Transport-Security', HSTS);
  }
}
