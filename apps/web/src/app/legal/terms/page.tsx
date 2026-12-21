import type { Metadata } from 'next';
import { LEGAL_TERMS_SECTIONS } from '@/lib/commerce';
import { CONTENT_LAST_UPDATED } from '@/lib/legal';

export const metadata: Metadata = {
  title: '服务条款',
  description: '节假日数据服务的服务内容、免费与开源说明、数据准确性口径、限流、可用性与责任限制。',
};

/** 静态页：内容不随时间变化，构建期固化即可。 */
export const dynamic = 'force-static';

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">服务条款</h1>
      <p className="mb-6 text-sm text-gray-600">最后更新：{CONTENT_LAST_UPDATED}</p>

      {LEGAL_TERMS_SECTIONS.map((section) => (
        <section key={section.title} className="border-t border-season-border py-5 first:border-t-0">
          <h2 className="mb-3 text-xl font-semibold">{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mb-3 leading-relaxed text-gray-700">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
