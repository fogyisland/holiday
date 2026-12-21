import type { Metadata } from 'next';
import { ZodiacPicker } from '@/components/horoscope/ZodiacPicker';

export const metadata: Metadata = {
  title: '今日星座',
  description: '十二星座今日运势：综合、爱情、事业、财运与健康，内容仅供文化参考。',
};

export default function HoroscopeIndex() {
  return (
    <div className="mx-auto max-w-4xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">星座</h1>
      <p className="text-sm text-gray-600">选择你的星座查看今日运势</p>
      <div className="mt-6">
        <ZodiacPicker />
      </div>
    </div>
  );
}
