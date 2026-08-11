import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { Day, DayType } from '@holiday/shared';

interface TodayProps {
  today: Day;
  weekday: string;
  nextHoliday: { date: string; name: string; daysUntil: number } | null;
}

const BADGE_BY_TYPE: Record<DayType, { variant: 'legal' | 'rest' | 'work'; label: string }> = {
  legal: { variant: 'legal', label: '法定节假日' },
  rest: { variant: 'rest', label: '休息日' },
  work: { variant: 'work', label: '工作日' },
};

export function TodaySnapshot({ today, weekday, nextHoliday }: TodayProps) {
  const meta = BADGE_BY_TYPE[today.dayType];
  return (
    // 首屏卡片用当日节气的渐变（`bg-season-gradient` 的端点来自 CSS 变量），
    // 取代原先固定的红/橙品牌渐变——首页是节气主题最该被看见的位置。
    <Card className="bg-season-gradient">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-sm text-gray-600">{today.date} · {weekday}</p>
          <h1 className="mt-1 text-4xl font-bold">{today.holidayName ?? '今日工作日'}</h1>
        </div>
        <Badge variant={meta.variant}>{meta.label}</Badge>
      </div>
      {nextHoliday && (
        <p className="mt-4 text-sm text-gray-600">
          距 {nextHoliday.name} 还有 <span className="font-semibold text-holiday-legal">{nextHoliday.daysUntil}</span> 天
        </p>
      )}
    </Card>
  );
}
