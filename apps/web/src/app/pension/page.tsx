import type { Metadata } from 'next';
import { PensionForm } from '@/components/pension/PensionForm';
import { LoginPromptBanner } from '@/components/auth/LoginPromptBanner';
import { SectionHeading } from '@/components/commerce/SectionHeading';

export const metadata: Metadata = {
  title: '退休金计算',
  description:
    '按国发〔2005〕38 号的计发办法测算基本养老金：基础养老金、个人账户养老金与过渡性养老金，' +
    '并按 2025 年起的渐进式延迟退休政策推算法定退休年龄。',
};

/**
 * 退休金计算页。
 *
 * 计算在服务端完成（`/api/v1/pension/calculate`），页面只负责输入与展示——
 * 两处各写一套算法，早晚会算出两个数。
 */
export default function PensionPage() {
  return (
    <div className="mx-auto max-w-5xl p-4 py-8">
      <SectionHeading
        eyebrow="退休金测算"
        title="算算退休后能领多少"
        description="按现行计发办法与延迟退休政策测算。参数全部可填，结果附计算依据——包括法定退休年龄与最低缴费年限是否达标。"
      />

      <LoginPromptBanner feature="保存退休金测算结果" />
      <PensionForm />

      <p className="mt-6 text-xs leading-relaxed text-gray-600">
        本工具只适用于<strong>城镇职工基本养老保险</strong>，不含城乡居民养老保险与职业年金。
        计发基数、个人账户记账利率等参数随年度与地区变化，请按当地社保部门公布的数值填写；
        结果为估算值，实际待遇以社保经办机构核算为准。
      </p>
    </div>
  );
}
