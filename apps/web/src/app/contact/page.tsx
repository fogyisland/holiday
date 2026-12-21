import type { Metadata } from 'next';
import Link from 'next/link';
import { LeadForm } from '@/components/contact/LeadForm';
import { SectionHeading } from '@/components/commerce/SectionHeading';
import { ENDPOINTS } from '@/lib/commerce';

export const metadata: Metadata = {
  title: '获取 API Key',
  description:
    '申请 API Key（提高限流、访问后台接口）、反馈纠错或提改进建议。数据类端点匿名可调，无需申请也能直接使用。',
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl p-4 py-8">
      <SectionHeading
        eyebrow="反馈与支持"
        title="申请 Key，或说说你的想法"
        description="API Key 用于提高限流与访问后台接口；纠错、数据口径的疑问、改进建议，都欢迎在这里提。"
      />

      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <LeadForm />
      </div>

      <section className="mt-8 rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="mb-2 text-lg font-bold">不申请也能用</h2>
        <p className="text-sm leading-relaxed text-gray-700">
          {ENDPOINTS.filter((e) => e.auth === 'none').length} 个数据类端点匿名可调、120 次/分钟，不需要注册也不需要 Key。
          本站是免费开源项目，API 不需要购买凭证——只有后台接口和更高的限流需要 Key。
        </p>
        <p className="mt-3 text-sm">
          <Link href="/api-docs" className="text-holiday-legal underline hover:brightness-90">
            查看 API 文档 →
          </Link>
          <span className="ml-2 text-xs text-gray-600">
            或直接调用 <code>GET /api/v1/calendar?year=2026&amp;month=10</code>
          </span>
        </p>
      </section>
    </div>
  );
}
