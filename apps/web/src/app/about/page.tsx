import type { Metadata } from 'next';
import Link from 'next/link';
import { todayInShanghai } from '@/lib/date';
import {
  COPYRIGHT_LINE,
  DATA_SOURCE_LINE,
  DISCLAIMER_PARAGRAPHS,
} from '@/lib/legal';

export const metadata: Metadata = {
  title: '关于',
  description: '节假日站点的项目介绍、数据来源说明、免责声明与版权声明。',
};

export const dynamic = 'force-static';

/**
 * 关于页（服务端组件）。五个章节：项目介绍 / 数据来源 / 免责声明 / 联系方式 / 版权声明。
 *
 * 文案全部来源于 `lib/legal.ts`，避免与 Footer 漂移。版权年份从
 * `todayInShanghai()` 推导（构建期注入，因为页面是 force-static）。
 */
export default function AboutPage() {
  const year = Number(todayInShanghai().slice(0, 4));
  const snapshotDate = todayInShanghai();

  return (
    <div className="mx-auto max-w-3xl p-4">
      <h1 className="mb-2 text-3xl font-bold">关于本网站</h1>
      <p className="mb-6 text-sm text-gray-600">
        最后更新：{snapshotDate}
      </p>

      {/* 项目介绍 */}
      <section className="py-6">
        <h2 className="mb-3 text-2xl font-semibold">项目介绍</h2>
        <p className="leading-relaxed text-gray-700">
          节假日是一个面向中国用户的节假日与文化参考站点，提供节假日年历、
          黄历、星座运势与法定薪酬计算四类功能。本站为个人项目，由
          “节假日” 团队维护，目标是提供合规、克制、不接广告的工具型内容。
          所有计算与展示均以中国大陆现行法规及国务院公告为准。
        </p>
      </section>

      {/* 数据来源 */}
      <section className="py-6">
        <h2 className="mb-3 text-2xl font-semibold">数据来源说明</h2>
        <p className="mb-3 leading-relaxed text-gray-700">
          本站数据通过 <code>scripts/seed.sh</code> <strong>手动定期更新</strong>
          （调用 data-ingest CLI），<strong>非实时同步</strong> gov.cn。
          当前页面的数据更新截止 {snapshotDate}，具体抓取窗口详见站内公告。
          gov.cn 国务院公告是唯一权威来源；本站仅做收录与排版，不另行核实最新调休通知。
        </p>
        <ul className="list-disc space-y-1 pl-6 text-gray-700">
          <li>
            <strong>法定节假日与调休</strong>：来自国务院公告（gov.cn）。
          </li>
          <li>
            <strong>农历、节气、干支</strong>：使用 <code>lunar-javascript</code> 开源库计算。
          </li>
          <li>
            <strong>休息日、调休规则、薪酬倍数</strong>：自研规则引擎，按《劳动法》第 44 条推断。
          </li>
        </ul>
        <p className="mt-3 leading-relaxed text-gray-700">
          若国务院公告与规则引擎结果冲突，<strong>请以国务院公告为准</strong>。
        </p>
      </section>

      {/* 免责声明 */}
      <section className="py-6">
        <h2 className="mb-3 text-2xl font-semibold">免责声明</h2>
        <ul className="list-disc space-y-2 pl-6 text-gray-700">
          {DISCLAIMER_PARAGRAPHS.map((para) => (
            <li key={para}>{para}</li>
          ))}
        </ul>
      </section>

      {/* 联系方式 */}
      <section className="py-6">
        <h2 className="mb-3 text-2xl font-semibold">联系方式</h2>
        <p className="leading-relaxed text-gray-700">
          反馈、纠错与合作建议，请通过{' '}
          <Link
            href="https://github.com/fogyisland/holiday/issues"
            className="underline hover:text-holiday-legal"
            rel="noopener noreferrer"
            target="_blank"
          >
            GitHub issue 区
          </Link>{' '}
          提交。本站不公开电话或邮箱。
        </p>
      </section>

      {/* 版权声明 */}
      <section className="py-6">
        <h2 className="mb-3 text-2xl font-semibold">版权声明</h2>
        <p className="leading-relaxed text-gray-700">
          {COPYRIGHT_LINE(year)}。{DATA_SOURCE_LINE}。
        </p>
      </section>
    </div>
  );
}