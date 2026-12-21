import type { Metadata } from 'next';
import Link from 'next/link';
import { SectionHeading } from '@/components/commerce/SectionHeading';
import { CtaBand } from '@/components/commerce/CtaBand';
import { OPEN_SOURCE } from '@/lib/commerce';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

export const metadata: Metadata = {
  title: '开源与免费',
  description:
    '本站是免费开源项目：全部功能免费开放、API 数据端点匿名可调，源码以 MIT 许可完整开放，可自建实例。',
};

/**
 * 「开源与免费」页。
 *
 * 这一页替代商业站常见的定价页。读者来这里的两个问题只有两个：
 * **要不要花钱**、**能不能自己跑一份**。所以页面结构就这两段，
 * 不堆功能表——功能表在首页的能力矩阵里已经有一份。
 */
export default function OpenSourcePage() {
  return (
    <div className="mx-auto max-w-4xl p-4 py-8">
      <SectionHeading
        eyebrow="免费开源"
        title={OPEN_SOURCE.title}
        description={OPEN_SOURCE.summary}
      />

      <div className="grid gap-4 md:grid-cols-2">
        {OPEN_SOURCE.points.map((point) => (
          <article
            key={point.title}
            className="rounded-lg border border-season-border bg-season-surface p-5"
          >
            <h2 className="text-base font-bold">{point.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-700">{point.description}</p>
          </article>
        ))}
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-bold">{OPEN_SOURCE.selfHostTitle}</h2>
        <ol className="space-y-4">
          {OPEN_SOURCE.selfHostSteps.map((step) => (
            <li
              key={step.title}
              className="rounded-lg border border-season-border bg-season-surface p-5"
            >
              <h3 className="text-sm font-bold">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">{step.description}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm leading-relaxed text-gray-700">
          完整的环境变量、部署步骤与数据采集流程写在仓库的 <code>README.md</code> 里；
          遇到问题可以在 <Link href="/contact" className="underline">反馈与支持</Link> 里提。
        </p>
      </section>

      <section className="mt-10 rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="mb-2 text-xl font-bold">许可</h2>
        <p className="text-sm leading-relaxed text-gray-700">{OPEN_SOURCE.licenseNote}</p>
        <p className="mt-3 text-sm leading-relaxed text-gray-700">
          源码采用 MIT 许可。你可以自由使用、复制、修改、合并、分发与再许可，
          唯一要求是保留版权与许可声明。
        </p>
        <Link
          href="/legal/terms"
          className={cn(
            'mt-4 inline-block rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          阅读使用条款
        </Link>
      </section>

      <div className="mt-10">
        <CtaBand />
      </div>
    </div>
  );
}
