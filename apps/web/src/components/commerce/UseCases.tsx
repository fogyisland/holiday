import Link from 'next/link';
import { USE_CASES } from '@/lib/commerce';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 应用场景。
 *
 * 每个场景后面挂着**真实存在的端点**——场景描述如果不能落到具体接口上，
 * 就只是形容词。这里直接把端点写出来，读者能顺着点过去验证。
 */
export function UseCases() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {USE_CASES.map((useCase) => (
        <article
          key={useCase.id}
          className="rounded-lg border border-season-border bg-season-surface p-5"
        >
          <h3 className="text-lg font-bold">{useCase.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-gray-700">{useCase.description}</p>
          <p className="mt-3 text-xs text-gray-600">涉及端点</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {useCase.endpoints.map((endpoint) => (
              <li key={endpoint}>
                <Link
                  href="/api-docs"
                  className={`inline-block rounded bg-season-bg px-2 py-0.5 font-mono text-xs text-gray-800 hover:text-holiday-legal ${FOCUS_RING}`}
                >
                  {endpoint}
                </Link>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
