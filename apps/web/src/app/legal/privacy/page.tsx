import type { Metadata } from 'next';
import { LEGAL_PRIVACY_SECTIONS } from '@/lib/commerce';
import { CONTENT_LAST_UPDATED } from '@/lib/legal';

export const metadata: Metadata = {
  title: '隐私政策',
  description: '本站收集哪些信息、用途、Cookie 与第三方情况、保留期限与删除请求方式。',
};

/** 静态页：内容不随时间变化，构建期固化即可。 */
export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">隐私政策</h1>
      <p className="mb-6 text-sm text-gray-600">最后更新：{CONTENT_LAST_UPDATED}</p>

      {LEGAL_PRIVACY_SECTIONS.map((section) => (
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
