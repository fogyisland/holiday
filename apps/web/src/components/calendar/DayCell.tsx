import { cn } from '@/lib/utils';
import type { Day } from '@holiday/shared';

/**
 * A single day cell in the year calendar. Renders the day-of-month and a label
 * that reflects the day's significance:
 *   - 调休 (makeup workday) — shown with `班` and a distinct style
 *   - 法定节假日 — `holidayName` (or `假` as fallback)
 *   - 休息日 — `休` (only when there is no `holidayName`)
 *   - 普通工作日 — no label
 */
export function DayCell({ day }: { day: Day }) {
  const dayOfMonth = Number(day.date.slice(8, 10));
  const isMakeup = day.isMakeupWork;
  const isLegal = day.dayType === 'legal' || day.isLegalHoliday;
  const isRest = day.dayType === 'rest' || day.isObservedOff;

  // 普通工作日走节气表面色；下面三种特殊日仍用 holiday.* 语义色，语义优先于主题。
  let bg = 'bg-season-surface';
  let label: string | null = null;
  let labelClass = '';

  if (isMakeup) {
    bg = 'bg-holiday-makeup/20';
    label = '班';
    labelClass = 'text-holiday-makeup';
  } else if (isLegal) {
    bg = 'bg-holiday-legal/10';
    label = day.holidayName ?? '假';
    labelClass = 'text-holiday-legal';
  } else if (isRest) {
    bg = 'bg-holiday-rest/15';
    label = day.holidayName ?? '休';
    labelClass = 'text-holiday-rest';
  }

  return (
    <div className={cn('aspect-square border border-gray-100 p-1 text-xs', bg)}>
      <div className="font-mono">{dayOfMonth}</div>
      {label && <div className={cn('text-[10px]', labelClass)}>{label}</div>}
    </div>
  );
}
