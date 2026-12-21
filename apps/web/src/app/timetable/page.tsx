import type { Metadata } from 'next';
import { TimetableBuilder } from '@/components/timetable/TimetableBuilder';
import { LoginPromptBanner } from '@/components/auth/LoginPromptBanner';

export const metadata: Metadata = {
  title: '排课系统',
  description:
    '按学期生成班级课表：课程目录与课时参考值来自教育部课程方案，自动避开法定假日，并报告教师冲突与未排满的课时。',
};

export default function TimetablePage() {
  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">排课系统</h1>
      <p className="mb-6 text-sm leading-relaxed text-gray-700">
        填好学期、班级课时与教师任课，生成一张学期课表。法定假日自动停课；
        教师冲突与排不满的课时会单独列出来。
      </p>

      <LoginPromptBanner feature="保存排课方案与课表" />
      <TimetableBuilder />
    </div>
  );
}
