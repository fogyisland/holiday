import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { CalendarDay } from '@/lib/api';

/**
 * 万年历的单个日期格。
 *
 * 一个格子里叠了四层信息，自上而下是：
 * 1. 公历日号；
 * 2. 农历日（**初一**显示月名，如「八月」，这是万年历的传统排法）；
 * 3. 节气或法定假日标记；
 * 4. 选中态的高亮边框。
 *
 * 法定假日的语义色（`holiday.*`）优先于节气主题色——主题只负责表面层，
 * 语义色负责「这一天是什么性质」，两者不能互相覆盖。
 */
export function CalendarDayCell({
  day,
  selected,
  onSelect,
}: {
  day: CalendarDay;
  selected: boolean;
  onSelect: (date: string) => void;
}) {
  const dayOfMonth = Number(day.date.slice(8, 10));
  const isMakeup = day.isMakeupWork;
  const isLegal = day.dayType === 'legal' || day.isLegalHoliday;
  const isRest = day.dayType === 'rest' || day.isObservedOff;

  // 农历日：初一显示月名，其余显示日名。
  const lunarLabel = day.lunar.lunarDay === 1 ? day.lunar.monthZh : day.lunar.dayZh;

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
    <button
      type="button"
      onClick={() => onSelect(day.date)}
      /*
        选中态用 `aria-current="date"`，**不要**用 `aria-pressed`。
        `aria-pressed` 的语义是「可切换的开关按钮」：读屏会把 365 个日期格
        念成 365 个「按钮，已按下 / 未按下」，而不是「已选中 10 月 1 日」。
        `aria-current="date"` 表达的正是「当前所在的日期」，与同项目
        `components/almanac/LaohuangliMonthStrip.tsx` 的用法一致。
      */
      aria-current={selected ? 'date' : undefined}
      aria-label={`${day.date} ${day.weekdayZh} 农历${day.lunar.monthZh}${day.lunar.dayZh}${
        day.holidayName ? ` ${day.holidayName}` : ''
      }${day.solarTerm ? ` ${day.solarTerm}` : ''}`}
      className={cn(
        'flex min-h-[4.25rem] flex-col items-start justify-between overflow-hidden rounded-sm border border-season-border p-1 text-left transition sm:aspect-square sm:min-h-0',
        bg,
        selected && 'ring-2 ring-holiday-legal ring-offset-1 ring-offset-season-surface',
        'hover:border-season-accent',
        FOCUS_RING,
      )}
    >
      <span className="font-mono text-sm leading-none">{dayOfMonth}</span>
      <span className="w-full truncate text-[10px] leading-tight text-gray-700">{lunarLabel}</span>
      {day.solarTerm && (
        <span className="w-full truncate text-[10px] leading-tight text-season-accent">
          {day.solarTerm}
        </span>
      )}
      {label && (
        <span className={cn('w-full truncate text-[10px] leading-tight', labelClass)}>{label}</span>
      )}
    </button>
  );
}
