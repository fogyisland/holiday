import { FAQ } from '@/lib/commerce';

/**
 * 常见问题。
 *
 * 用原生 `<details>`/`<summary>`：无需 JS 即可展开，键盘可操作，
 * 搜索引擎也能读出内容。
 *
 * 同时输出 `FAQPage` 结构化数据——FAQ 是商务站最容易拿到的富媒体结果
 * 形态，而这里的问答内容本身是**可见文本**，符合搜索引擎对结构化数据
 * 「必须与页面内容一致」的要求。
 */
export function Faq() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <dl className="divide-y divide-season-border rounded-lg border border-season-border bg-season-surface px-5">
        {FAQ.map((item) => (
          <details key={item.question} className="py-4">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">
              <span className="mr-2 text-holiday-legal">Q</span>
              {item.question}
            </summary>
            <p className="mt-2 leading-relaxed text-gray-700">
              <span className="mr-2 font-semibold text-holiday-legal">A</span>
              {item.answer}
            </p>
          </details>
        ))}
      </dl>
    </div>
  );
}
