import type { Metadata } from 'next';
import Link from 'next/link';
import { SectionHeading } from '@/components/commerce/SectionHeading';
import { CtaBand } from '@/components/commerce/CtaBand';
import { UseCases } from '@/components/commerce/UseCases';
import { ENDPOINTS } from '@/lib/commerce';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

export const metadata: Metadata = {
  title: '解决方案',
  description:
    '节假日数据服务在人事排班、考勤薪酬、企业日历与内容排期中的落地方式：从接口选型到上线节奏。',
};
/** 落地流程。四步，短到能一句话讲清楚，比长篇的服务介绍更让人信任。 */
const STEPS: ReadonlyArray<{ title: string; description: string }> = [
  {
    title: '1 · 验证接口',
    description:
      '用公开端点拉一段真实数据，确认农历、节气与法定假日的口径符合你的预期。' +
      '这一步不需要任何申请，也不用花钱。',
  },
  {
    title: '2 · 直接用，或自建',
    description:
      '匿名调用就够用的话，直接用公共实例即可。' +
      '需要内网部署、更高限流或自己掌控数据更新节奏，就 fork 一份自己跑——源码以 MIT 许可完整开放。',
  },
  {
    title: '3 · 对接联调',
    description:
      '按 OpenAPI 3.1 规范接入，条件请求（ETag）能显著减少重复流量。' +
      '联调阶段的问题直接提出来。',
  },
  {
    title: '4 · 上线与运营',
    description:
      '数据按年滚动更新，节假日前后变动会被覆盖式更新。' +
      '自部署实例可以用采集脚本定期刷新。',
  },
];

export default function SolutionsPage() {
  return (
    <div className="mx-auto max-w-5xl p-4 py-8">
      <SectionHeading
        eyebrow="解决方案"
        title="从一条接口到一套排班规则"
        description="下面是常见的落地场景与推进方式。每一步都能独立验证，不存在「先签合同再看到效果」。"
      />

      <UseCases />

      <section className="mt-10">
        <h2 className="mb-3 text-xl font-bold">落地流程</h2>
        <ol className="grid gap-3 md:grid-cols-2">
          {STEPS.map((step) => (
            <li
              key={step.title}
              className="rounded-lg border border-season-border bg-season-surface p-4"
            >
              <h3 className="text-sm font-bold">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-xl font-bold">接口怎么选</h2>
        <div className="overflow-x-auto rounded-lg border border-season-border">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-season-bg text-xs text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  场景
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  建议接口
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { scene: '排班表自动跳过法定假日', api: 'GET /calendar、GET /holidays' },
                { scene: '假期工资估算', api: 'GET /days、POST /pay/calculate' },
                { scene: '团队共享万年历', api: 'GET /calendar、GET /calendar/day' },
                { scene: '农历与节气排期', api: 'GET /lunar、GET /solar-terms' },
                { scene: '黄历宜忌筛选', api: 'GET /almanac' },
                { scene: '大批量同步', api: 'GET /export/calendar（公开，30 次/分钟）' },
              ].map((row) => (
                <tr key={row.scene} className="border-t border-season-border">
                  <th scope="row" className="px-4 py-2 font-normal text-gray-800">
                    {row.scene}
                  </th>
                  <td className="px-4 py-2 font-mono text-xs text-gray-700">{row.api}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-600">
          完整端点清单共 {ENDPOINTS.length} 个，见{' '}
          <Link href="/api-docs" className={cn('rounded underline hover:text-holiday-legal', FOCUS_RING)}>
            API 文档
          </Link>
          。
        </p>
      </section>

      <div className="mt-10">
        <CtaBand />
      </div>
    </div>
  );
}
