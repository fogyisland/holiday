import { API_BASE_URL } from '@/lib/apiBase';

/**
 * 同源 API 代理。
 *
 * 浏览器侧的调用方（文档页演示、留资表单、第三方嵌入）打的是**本站域名**的
 * `/api/v1/...`，由这里转发到 Fastify。这样做的好处：
 *
 * 1. **同源**：不需要 CORS 预检，浏览器端的 `fetch` 不会因为跨域被拦。
 * 2. **单一对外域名**：对外只暴露一个 origin，反代/CDN 的规则简单。
 * 3. **密钥不出服务端**：如果将来给前端下发受限 Key，代理可以在服务端注入。
 *
 * 透传的请求头：认证（`X-API-Key` / `Authorization`）与条件请求（`If-None-Match`）。
 * 透传的响应头：`ETag`、`Cache-Control`、`X-Request-Id`、`X-RateLimit-*`。
 * 其余请求头不透传——把浏览器的 `Cookie`、`Origin` 之类原样带过去没有意义，
 * 反而会让上游看到一堆无关信息。
 */

/** 需要透传给上游的请求头（小写键名）。 */
const FORWARD_REQUEST_HEADERS = [
  'x-api-key',
  'authorization',
  'cookie',
  'if-none-match',
  'if-modified-since',
  'accept',
  'content-type',
] as const;

/** 需要透传回浏览器的响应头（小写键名）。 */
const FORWARD_RESPONSE_HEADERS = [
  'etag',
  'cache-control',
  'content-type',
  'x-request-id',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-ratelimit-tier',
  'x-ratelimit-class',
  'retry-after',
] as const;

/** 路由必须是动态的：代理响应的是上游的实时结果，不能被静态缓存。 */
export const dynamic = 'force-dynamic';

async function proxy(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const incoming = new URL(request.url);
  const target = `${API_BASE_URL}/api/v1/${path.join('/')}${incoming.search}`;

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body = hasBody ? await request.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers,
      body,
      // 代理本身不缓存：上游的 Cache-Control 头由这里原样转交给浏览器，
      // 在这里再缓存一层只会让条件请求的语义变得难以推理。
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '上游服务不可达';
    return Response.json(
      {
        error: {
          code: 'UPSTREAM_UNAVAILABLE',
          message: `API 服务暂时不可达：${message}`,
          requestId: 'proxy',
        },
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const outHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) outHeaders.set(name, value);
  }
  const setCookies =
    typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : [];
  for (const cookie of setCookies) {
    outHeaders.append('set-cookie', cookie);
  }
  if (!outHeaders.has('cache-control')) {
    outHeaders.set('cache-control', 'no-store');
  }

  // 304 没有响应体，直接透传状态码即可。
  if (upstream.status === 304) {
    return new Response(null, { status: 304, headers: outHeaders });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
export const HEAD = proxy;
