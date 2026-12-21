import type { Metadata } from 'next';
import Link from 'next/link';
import { SectionHeading } from '@/components/commerce/SectionHeading';
import { ENDPOINTS } from '@/lib/commerce';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

export const metadata: Metadata = {
  title: 'API 文档',
  description:
    `节假日数据 API 的完整说明：响应信封、错误码、鉴权方式、限流规则与全部 ${ENDPOINTS.length} 个端点。附 OpenAPI 3.1 规范下载。`,
};

/**
 * API 文档页。
 *
 * 与 `/api/v1/openapi.json` 是**同一份描述的两种呈现**：机器读的规范在
 * API 里，人读的在这里。两边若各写一份，迟早会对不上——所以端点清单
 * 来自 `lib/commerce.ts` 的同一份数据，OpenAPI 规范由 API 服务生成。
 */
export default function ApiDocsPage() {
  return (
    <div className="mx-auto max-w-5xl p-4 py-8">
      <SectionHeading
        eyebrow="开发者文档"
        title="节假日数据 API"
        description="面向开发者的 REST 接口。数据类端点全部公开匿名可调；后台管理与代理接口需要 API Key。"
      />

      <nav aria-label="文档目录" className="mb-8 flex flex-wrap gap-2 text-sm">
        {[
          { href: '#basics', label: '基本约定' },
          { href: '#auth', label: '鉴权' },
          { href: '#limits', label: '限流' },
          { href: '#endpoints', label: '端点' },
          { href: '#errors', label: '错误码' },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className={cn(
              'rounded border border-season-border px-3 py-1 hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            {item.label}
          </a>
        ))}
      </nav>

      <section id="basics" className="scroll-mt-24 border-t border-season-border pt-6">
        <h2 className="mb-3 text-xl font-bold">基本约定</h2>
        <ul className="list-disc space-y-1.5 pl-6 text-sm leading-relaxed text-gray-700">
          <li>
            <strong>基址</strong>：本站同源路径 <code>/api/v1</code>；也可直连 API 服务（默认同源端口{' '}
            <code>http://&lt;host&gt;:3856/api/v1</code>）。
          </li>
          <li>
            <strong>成功信封</strong>：<code>{'{ data, meta }'}</code>，其中{' '}
            <code>meta.source</code> 取值 <code>official</code>（官方公告）或{' '}
            <code>computed</code>（推算）。
          </li>
          <li>
            <strong>错误信封</strong>：<code>{'{ error: { code, message, requestId } }'}</code>，
            requestId 与响应头 <code>X-Request-Id</code> 一致，便于排障时对齐日志。
          </li>
          <li>
            <strong>日期格式</strong>：公历一律 <code>YYYY-MM-DD</code>；年份范围 1900–2100。
          </li>
          <li>
            <strong>条件请求</strong>：响应带 <code>ETag</code>，重复请求带{' '}
            <code>If-None-Match</code> 命中即返回 304，不重传响应体。
          </li>
        </ul>
      </section>

      <section id="auth" className="scroll-mt-24 border-t border-season-border pt-6">
        <h2 className="mb-3 text-xl font-bold">鉴权</h2>
        <p className="mb-2 text-sm leading-relaxed text-gray-700">
          <strong>数据类端点全部公开</strong>——万年历、节假日、黄历、星座、薪酬计算、批量导出，
          匿名可调，不需要注册，也不收费。免费开源项目的 API 不该有购买凭证。
        </p>
        <p className="mb-2 text-sm leading-relaxed text-gray-700">
          需要 Key 的是后台端点（<code>/admin/leads</code> 会读出访客留的联系方式，{' '}
          <code>/admin/holiday-*</code> 会写假日数据）与全站代理 <code>/proxy</code>；
          此外带上有效 Key（或已审批 Token）的请求会进入更高的限流配额桶：
        </p>
        <pre className="overflow-x-auto rounded-lg border border-season-border bg-season-surface p-4 text-xs">
          <code>{`X-API-Key: <your-key>
# 或
Authorization: Bearer <your-key>`}</code>
        </pre>
        <p className="mt-2 text-xs text-gray-600">
          Key 只从请求头读取，不接受 query string——URL 会进浏览器历史与访问日志。
          自部署实例在 <code>API_KEYS</code> 环境变量里自行配置，逗号分隔即可。
        </p>
      </section>

      <section id="limits" className="scroll-mt-24 border-t border-season-border pt-6">
        <h2 className="mb-3 text-xl font-bold">限流</h2>
        <div className="overflow-x-auto rounded-lg border border-season-border">
          <table className="w-full min-w-[26rem] text-left text-sm">
            <thead className="bg-season-bg text-xs text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  调用方
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  频次上限
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  配额桶
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { tier: '匿名（无 Key）', limit: '120 次/分钟', bucket: '按来源 IP' },
                { tier: '带有效 API Key', limit: '600 次/分钟', bucket: '按 Key' },
                { tier: '批量导出端点', limit: '30 次/分钟', bucket: '按来源 IP' },
                { tier: '线索表单提交', limit: '5 次/分钟', bucket: '按来源 IP' },
              ].map((row) => (
                <tr key={row.tier} className="border-t border-season-border">
                  <th scope="row" className="px-4 py-2 font-normal text-gray-800">
                    {row.tier}
                  </th>
                  <td className="px-4 py-2 text-gray-700">{row.limit}</td>
                  <td className="px-4 py-2 text-gray-700">{row.bucket}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-600">
          响应头 <code>X-RateLimit-Limit</code> / <code>X-RateLimit-Remaining</code> /{' '}
          <code>X-RateLimit-Reset</code> 给出当前额度与重置时间，<code>X-RateLimit-Class</code>{' '}
          标明当前是匿名还是带 Key 的配额桶。超限时返回 429。自部署实例可自行调整这些数值。
        </p>
      </section>

      <section id="endpoints" className="scroll-mt-24 border-t border-season-border pt-6">
        <h2 className="mb-3 text-xl font-bold">端点</h2>
        <div className="overflow-x-auto rounded-lg border border-season-border">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-season-bg text-xs text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  方法
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  路径
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  说明
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  鉴权
                </th>
              </tr>
            </thead>
            <tbody>
              {ENDPOINTS.map((endpoint) => (
                <tr
                  key={`${endpoint.method} ${endpoint.path}`}
                  className="border-t border-season-border"
                >
                  <td className="px-4 py-2 font-mono text-xs">{endpoint.method}</td>
                  <td className="px-4 py-2 font-mono text-xs">{endpoint.path}</td>
                  <td className="px-4 py-2 text-gray-700">{endpoint.summary}</td>
                  <td className="px-4 py-2 text-xs text-gray-600">
                    {endpoint.auth === 'none' ? '公开' : '需 Key'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm">
          <Link
            href="/api/v1/openapi.json"
            className="text-holiday-legal underline hover:brightness-90"
          >
            下载 OpenAPI 3.1 规范 →
          </Link>
          <span className="ml-2 text-xs text-gray-600">
            机器可读描述，含全部请求参数与响应 schema，可直接导入 Postman / Swagger UI。
          </span>
        </p>
      </section>

      <section id="errors" className="scroll-mt-24 border-t border-season-border pt-6">
        <h2 className="mb-3 text-xl font-bold">错误码</h2>
        <div className="overflow-x-auto rounded-lg border border-season-border">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-season-bg text-xs text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  HTTP
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  code
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  含义
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { http: '400', code: 'INVALID_QUERY', meaning: '查询参数不合法' },
                { http: '400', code: 'INVALID_RANGE', meaning: '日期区间超出允许范围' },
                { http: '400', code: 'INVALID_YEAR', meaning: '年份不在 1900–2100 之间' },
                { http: '400', code: 'INVALID_DATE', meaning: '日期非法' },
                { http: '400', code: 'INVALID_BODY', meaning: '请求体校验失败' },
                { http: '401', code: 'UNAUTHORIZED', meaning: '缺少或无效的 API Key' },
                { http: '403', code: 'FORBIDDEN', meaning: 'Key 档位不足，或服务端未开启该接口' },
                { http: '404', code: 'NOT_FOUND', meaning: '资源不存在' },
                { http: '429', code: 'RATE_LIMIT', meaning: '超出配额，响应头给出重试时间' },
                { http: '502', code: 'UPSTREAM_UNAVAILABLE', meaning: '同源代理无法连接 API 服务' },
              ].map((row) => (
                <tr key={row.code} className="border-t border-season-border">
                  <td className="px-4 py-2 font-mono text-xs">{row.http}</td>
                  <td className="px-4 py-2 font-mono text-xs">{row.code}</td>
                  <td className="px-4 py-2 text-gray-700">{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
