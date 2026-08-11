import { ZodiacPicker } from '@/components/horoscope/ZodiacPicker';

export default function HoroscopeIndex() {
  return (
    <div className="mx-auto max-w-4xl p-4">
      <h1 className="mb-2 text-3xl font-bold">星座</h1>
      <p className="text-sm text-gray-500">选择你的星座查看今日运势</p>
      <div className="mt-6">
        <ZodiacPicker />
      </div>
    </div>
  );
}
