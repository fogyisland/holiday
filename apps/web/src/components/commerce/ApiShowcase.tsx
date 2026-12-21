import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { API_SAMPLE_REQUEST, API_SAMPLE_RESPONSE, ENDPOINTS } from '@/lib/commerce';

/**
 * API 展示区。
 *
 * 左边是**能直接复制**的 curl 命令与真实响应结构，右边是端点清单。
 * 商务页上放一段假代码不如放一段真代码——读者会自己去跑，跑通了才算数。
 */
export function ApiShowcase() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div>
          <p className="mb-1 text-sm font-semibold">发起请求</p>
          <pre className="overflow-x-auto rounded-lg border border-season-border bg-season-surface p-4 text-xs leading-relaxed text-gray-800">
            <code>{API_SAMPLE_REQUEST}</code>
          </pre>
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold">返回结果</p>
          <pre className="overflow-x-auto rounded-lg border border-season-border bg-season-surface p-4 text-xs leading-relaxed text-gray-800">
            <code>{API_SAMPLE_RESPONSE}</code>
          </pre>
        </div>
        <p className="text-xs text-gray-600">
          所有响应使用统一信封 <code>{'{ data, meta }'}</code>，错误使用{' '}
          <code>{'{ error: { code, message, requestId } }'}</code>；响应头带 ETag，
          带 <code>If-None-Match</code> 重复请求返回 304。
        </p>
      </div>

      <div className="min-w-0">
        <p className="mb-2 text-sm font-semibold">端点一览（共 {ENDPOINTS.length} 个）</p>
        <div className="max-h-[32rem] overflow-auto rounded-lg border border-season-border">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="sticky top-0 bg-season-bg text-xs text-gray-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  方法
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  路径
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  说明
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  鉴权
                </th>
              </tr>
            </thead>
            <tbody>
              {ENDPOINTS.map((endpoint) => (
                <tr key={`${endpoint.method} ${endpoint.path}`} className="border-t border-season-border">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{endpoint.method}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{endpoint.path}</td>
                  <td className="px-3 py-2 text-gray-700">{endpoint.summary}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-600">
                    {endpoint.auth === 'none' ? '公开' : '需 Key'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link
          href="/api-docs"
          className={cn(
            'mt-4 inline-block rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          读完整文档 →
        </Link>
      </div>
    </div>
  );
}
