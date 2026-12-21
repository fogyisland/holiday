import { describe, it, expect, afterEach, vi } from 'vitest';
import { GET, POST } from '../src/app/api/v1/[...path]/route';

/**
 * 同源代理的行为。
 *
 * 代理是「浏览器能不能直接用 API」的关键一环：
 * 它必须把路径、查询串、认证头、条件请求头原样送到上游，
 * 再把 ETag / Cache-Control / 限流头原样带回来。
 */

/** fetch mock 的显式签名——不写的话 vitest 推断出的参数元组是空的，
 *   取 `mock.calls[0][0]` 会得到 undefined，测试就变成了「断言 undefined 不等于 undefined」。 */
type FetchSpy = ReturnType<
  typeof vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>
>;

describe('同源 API 代理', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function context(path: string[]) {
    return { params: Promise.resolve({ path }) };
  }

  it('把路径与查询串转发到上游', async () => {
    const fetchMock: FetchSpy = vi.fn(async () => new Response('{"data":[]}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await GET(
      new Request('http://localhost:3000/api/v1/calendar?year=2026&month=10'),
      context(['calendar']),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = fetchMock.mock.calls[0]?.[0] as string;
    expect(url).toContain('/api/v1/calendar');
    expect(url).toContain('year=2026');
    expect(url).toContain('month=10');
  });

  it('透传认证头与条件请求头', async () => {
    const fetchMock: FetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await GET(
      new Request('http://localhost:3000/api/v1/export/calendar?from=2026-01-01&to=2026-01-02', {
        headers: { 'x-api-key': 'k-123', 'if-none-match': 'W/"abc"' },
      }),
      context(['export', 'calendar']),
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Headers;
    expect(headers.get('x-api-key')).toBe('k-123');
    expect(headers.get('if-none-match')).toBe('W/"abc"');
  });

  it('透传会话 Cookie 供登录与后台鉴权，不透传无关请求头', async () => {
    const fetchMock: FetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await GET(
      new Request('http://localhost:3000/api/v1/auth/me', {
        headers: { cookie: 'holiday_session=abc123', 'x-unrelated-header': 'drop-me' },
      }),
      context(['auth', 'me']),
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Headers;
    expect(headers.get('cookie')).toBe('holiday_session=abc123');
    expect(headers.get('x-unrelated-header')).toBeNull();
  });

  it('把 ETag 与限流头带回浏览器', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response('{}', {
          status: 200,
          headers: {
            etag: 'W/"xyz"',
            'cache-control': 'public, s-maxage=86400',
            'x-ratelimit-remaining': '119',
          },
        }),
      ),
    );

    const res = await GET(
      new Request('http://localhost:3000/api/v1/days'),
      context(['days']),
    );

    expect(res.headers.get('etag')).toBe('W/"xyz"');
    expect(res.headers.get('cache-control')).toBe('public, s-maxage=86400');
    expect(res.headers.get('x-ratelimit-remaining')).toBe('119');
  });

  it('上游 304 时透传 304 且不带响应体', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 304, headers: { etag: 'W/"same"' } })),
    );

    const res = await GET(
      new Request('http://localhost:3000/api/v1/days'),
      context(['days']),
    );
    expect(res.status).toBe(304);
    expect(res.headers.get('etag')).toBe('W/"same"');
  });

  it('POST 时把请求体转发到上游', async () => {
    const fetchMock: FetchSpy = vi.fn(async () => new Response('{"data":{}}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await POST(
      new Request('http://localhost:3000/api/v1/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: '张三' }),
      }),
      context(['leads']),
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBeDefined();
  });

  it('上游不可达时返回 502 而不是抛出', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }),
    );

    const res = await GET(
      new Request('http://localhost:3000/api/v1/days'),
      context(['days']),
    );
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('UPSTREAM_UNAVAILABLE');
  });
});
