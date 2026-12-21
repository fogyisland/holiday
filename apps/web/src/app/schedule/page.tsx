import type { Metadata } from 'next';
import { ShiftScheduler } from '@/components/schedule/ShiftScheduler';
import { LoginPromptBanner } from '@/components/auth/LoginPromptBanner';

export const metadata: Metadata = {
  title: '人事排班',
  description:
    '按人员名单与排班条件生成月度排班表：避开不能上班的日期、固定周休日与法定假日，尽量均衡，并列出缺口。',
};

export default function SchedulePage() {
  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">人事排班</h1>
      <p className="mb-6 text-sm leading-relaxed text-gray-700">
        填好人员名单与排班条件，生成一张月度排班表。法定假日自动排除；
        排不满会明确列出缺口，不会偷偷少排人。
      </p>

      <LoginPromptBanner feature="保存排班方案与人员配置" />
      <ShiftScheduler />
    </div>
  );
}
