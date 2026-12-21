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
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">高中选科推荐</h1>
      <p className="mb-6 text-sm leading-relaxed text-gray-700">
        填入各科多次考试的分数与位次，算出最合理的选科组合：先看<strong>专业覆盖率</strong>
        （这个组合能报哪些专业大类），再看<strong>学科优势</strong>（位次折算后的相对水平）。
      </p>

      <LoginPromptBanner feature="保存选科推荐与成绩记录" />
      <SubjectSelector />

      <p className="mt-6 text-xs leading-relaxed text-gray-600">
        选科要求依据《普通高校本科招生专业选考科目要求指引（试行）》（教育部 2021）的通用规则整理，
        覆盖率按专业大类的粗略权重估算，只用于排序；真实要求以各高校当年发布的选考科目要求为准。
        八字部分属传统文化，仅供娱乐参考，不构成任何建议。
      </p>
    </div>
  );
}
