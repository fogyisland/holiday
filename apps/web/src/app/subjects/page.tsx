import type { Metadata } from 'next';
import { SubjectSelector } from '@/components/subjects/SubjectSelector';
import { LoginPromptBanner } from '@/components/auth/LoginPromptBanner';

export const metadata: Metadata = {
  title: '高中选科推荐',
  description:
    '按各科多次考试的分数与全省位次推荐选科组合：专业覆盖率（能报哪些专业）、学科优势与风险提示。' +
    '可选「八卦选科」按出生时间排四柱给出五行倾向（文化娱乐参考）。',
};

export default function SubjectsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <header className="mb-6 overflow-hidden rounded-2xl border border-season-border bg-season-gradient p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-3xl">
            <p className="inline-flex items-center rounded-full border border-season-border bg-season-surface/80 px-3 py-1 text-[11px] font-semibold tracking-wider text-holiday-legal">
              新高考 · 选科决策工具
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
              高中选科推荐
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-700 sm:text-base">
              填入各科多次考试的分数与位次，算出最合理的选科组合：先看
              <strong>专业覆盖率</strong>（这个组合能报哪些专业大类），再看
              <strong>学科优势</strong>（位次折算后的相对水平），并给出可执行的取舍建议。
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
            <div className="rounded-lg border border-season-border bg-season-surface/80 px-3 py-2">
              <p className="font-mono text-sm font-bold text-gray-900">40+</p>
              <p className="text-[11px] text-gray-600">专业大类覆盖</p>
            </div>
            <div className="rounded-lg border border-season-border bg-season-surface/80 px-3 py-2">
              <p className="font-mono text-sm font-bold text-gray-900">3+1+2 / 3+3</p>
              <p className="text-[11px] text-gray-600">两种选科模式</p>
            </div>
            <div className="col-span-2 rounded-lg border border-season-border bg-season-surface/80 px-3 py-2 sm:col-span-1">
              <p className="font-mono text-sm font-bold text-gray-900">模拟赋分</p>
              <p className="text-[11px] text-gray-600">位次折算 · 多场平均</p>
            </div>
          </div>
        </div>
      </header>

      <LoginPromptBanner feature="保存选科推荐与成绩记录" />
      <SubjectSelector />

      <footer className="mt-6 rounded-xl border border-season-border bg-season-surface p-4 text-xs leading-relaxed text-gray-600 shadow-sm">
        <p>
          <strong className="text-gray-700">数据说明：</strong>
          选科要求依据《普通高校本科招生专业选考科目要求指引（试行）》（教育部 2021）的通用规则整理，
          覆盖率按专业大类的粗略权重估算，只用于排序；真实要求以各高校当年发布的选考科目要求为准。
        </p>
        <p className="mt-1">
          <strong className="text-gray-700">娱乐声明：</strong>
          八字部分属传统文化，仅供娱乐参考，不构成任何建议。
        </p>
      </footer>
    </div>
  );
}
