import { Card } from '@/components/ui/Card';
import type { Almanac } from '@holiday/shared';

export function TodayAlmanac({ almanac }: { almanac: Almanac | null }) {
  if (!almanac) return null;
  const lunarLine = [almanac.lunarYear, almanac.monthZh, almanac.dayZh]
    .filter((part): part is string => part !== null)
    .join('');
  return (
    <Card>
      <h3 className="mb-3 text-lg font-semibold">今日黄历</h3>
      {lunarLine && <p className="text-sm text-gray-500">{lunarLine}</p>}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-holiday-yi">宜</p>
          <p className="mt-1 text-sm">{almanac.yi.join(' · ')}</p>
        </div>
        <div>
          <p className="text-xs text-holiday-ji">忌</p>
          <p className="mt-1 text-sm">{almanac.ji.join(' · ')}</p>
        </div>
      </div>
    </Card>
  );
}
