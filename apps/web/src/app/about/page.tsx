import type { Metadata } from 'next';
import Link from 'next/link';
import { todayInShanghai } from '@/lib/date';
import {
  CONTENT_LAST_UPDATED,
  COPYRIGHT_LINE,
  DATA_SOURCE_LINE,
  DISCLAIMER_PARAGRAPHS,
} from '@/lib/legal';
import { BRAND } from '@/lib/commerce';

export const metadata: Metadata = {
  title: '关于',
  description: '节假日数据服务的项目介绍、数据来源说明、免责声明与版权声明。',
};

export const dynamic = 'force-static';

/**
 * 关于页（服务端组件）。五个章节：项目介绍 / 数据来源 / 免责声明 / 联系方式 / 版权声明。
 *
 * 文案全部来源于 `lib/legal.ts`（法务段落）与 `lib/commerce.ts`（品牌介绍），
 * 避免与 Footer / 法律页漂移。
 *
 * 「最后更新」用的是**人工维护**的常量（`CONTENT_LAST_UPDATED`），不是构建时间 ——
 * 页面是 force-static 的，用 `todayInShanghai()` 只会显示构建那天的日期，
 * 哪怕文案一个字都没改过（法务页标注假日期属于合规瑕疵）。
 * 版权年份则由 `todayInShanghai()` 推导（构建期注入，因为页面是 force-static）。
 */
export default function AboutPage() {
  const year = Number(todayInShanghai().slice(0, 4));
  // 「数据更新截至」指的是**数据快照**的时间，不是文案更新时间。
  // 页面是 force-static 的，这个值固化在构建那一刻 —— 而文案本身多久没动，
  // 由上面那个人工维护的常量说明。
  const snapshotDate = todayInShanghai();

  return (
    <div className="mx-auto max-w-3xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">关于本网站</h1>
      <p className="mb-6 text-sm text-gray-600">最后更新：{CONTENT_LAST_UPDATED}</p>

      {/* 项目介绍 */}
      <section className="border-t border-season-border py-5 first:border-t-0">
        <h2 className="mb-3 text-xl font-semibold">项目介绍</h2>
        <p className="leading-relaxed text-gray-700">{BRAND.intro}</p>
        <p className="mt-3 leading-relaxed text-gray-700">
          本站提供两条路径：<strong>在线工具</strong>（万年历、黄历、星座、薪酬计算）
          面向日常查阅与核对；<strong>REST API</strong> 面向把它接进人事、考勤、
          排班与内容系统的开发者与团队。两者共享同一套数据与同一套口径。
        </p>
        <p className="mt-3 leading-relaxed text-gray-700">
          <strong>全部功能免费</strong>，没有付费墙、没有订阅、没有套餐。
          源码以 MIT 许可完整开放，欢迎自建一个属于你自己的实例。
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-6 text-gray-700">
          <li>
            <strong>万年历</strong>：1900–2100 年任意年月日，农历、干支、生肖、节气与法定假日同屏。
          </li>
          <li>
            <strong>法定节假日</strong>：以国务院办公厅公告为权威来源，调休补班单独标记。
          </li>
          <li>
            <strong>黄历</strong>：每日宜忌、冲煞、方位、彭祖百忌、吉神凶煞。
          </li>
          <li>
            <strong>星座运势</strong>：十二星座每日多维度评分与解读。
          </li>
          <li>
            <strong>薪酬计算</strong>：依《劳动法》第 44 条估算加班工资。
          </li>
        </ul>
      </section>

      {/* 数据来源 */}
      <section className="border-t border-season-border py-5">
        <h2 className="mb-3 text-xl font-semibold">数据来源说明</h2>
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
          每一条 API 响应都带 <code>meta.source</code> 字段，标明该批数据是
          <strong>官方公告</strong>（official）还是<strong>规则推算</strong>（computed）。
          若国务院公告与规则引擎结果冲突，<strong>请以国务院公告为准</strong>。
        </p>
      </section>

      {/* 免责声明 */}
      <section className="border-t border-season-border py-5">
        <h2 className="mb-3 text-xl font-semibold">免责声明</h2>
        <ul className="list-disc space-y-2 pl-6 text-gray-700">
          {DISCLAIMER_PARAGRAPHS.map((para) => (
            <li key={para}>{para}</li>
          ))}
        </ul>
      </section>

      {/* 联系方式 */}
      <section className="border-t border-season-border py-5">
        <h2 className="mb-3 text-xl font-semibold">联系方式</h2>
        <p className="leading-relaxed text-gray-700">
          API Key 申请、纠错与改进建议，请通过{' '}
          <Link href="/contact" className="underline hover:text-holiday-legal">
            反馈与支持
          </Link>{' '}
          提交。也可以到{' '}
          <a
            href="https://github.com/fogyisland/holiday/issues"
            className="underline hover:text-holiday-legal"
            rel="noopener noreferrer"
            target="_blank"
          >
            GitHub issue 区
          </a>{' '}
          提出。本站不公开电话或邮箱。
        </p>
      </section>

      {/* 版权声明 */}
      <section className="border-t border-season-border py-5">
        <h2 className="mb-3 text-xl font-semibold">版权声明</h2>
        <p className="leading-relaxed text-gray-700">
          {COPYRIGHT_LINE(year)}。{DATA_SOURCE_LINE}。
        </p>
      </section>
    </div>
  );
}
