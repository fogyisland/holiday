import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { WEEKDAY_LABELS, weekdayIndex, monthPath } from '@/lib/calendar';
import type { CalendarDay } from '@/lib/api';

/**
 * 年度万年历总览：12 个小月并排。
 *
 * 与月视图的信息密度不同，这里**只放三样东西**：公历日号、法定假日标记、
 * 农历初一（显示月名）。节气在总览里放不下——放进 365 个格子里等于噪音。
 * 需要节气与宜忌时切到月视图。
 *
 * 整年 365 个格子全是链接会让页面很重，因此这里的链接只给**有标记的日子**
 * （法定假日与初一），其余是静态文本。
 */
export function CalendarYearGrid({ year, days }: { year: number; days: CalendarDay[] }) {
  const byMonth = new Map<number, CalendarDay[]>();
  for (const day of days) {
    const month = Number(day.date.slice(5, 7));
    const list = byMonth.get(month);
    if (list) list.push(day);
    else byMonth.set(month, [day]);
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
        const monthDays = byMonth.get(month) ?? [];
        const first = monthDays[0];
        const leading = first ? weekdayIndex(first.date) : 0;
        return (
          <section key={month} className="rounded-lg border border-season-border bg-season-surface p-3">
            <h3 className="mb-2 text-sm font-semibold">
              <Link
                href={monthPath(year, month)}
                className={cn('rounded hover:text-holiday-legal', FOCUS_RING)}
              >
                {year} 年 {month} 月
              </Link>
            </h3>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-gray-600">
              {WEEKDAY_LABELS.map((label) => (
                <div key={label}>{label}</div>
              ))}
            </div>
            <div className="mt-0.5 grid grid-cols-7 gap-0.5">
              {Array.from({ length: leading }, (_, i) => (
                <div key={`pad-${i}`} />
              ))}
              {monthDays.map((day) => (
                <MiniDay key={day.date} day={day} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function MiniDay({ day }: { day: CalendarDay }) {
  const dayOfMonth = Number(day.date.slice(8, 10));
  const isLegal = day.dayType === 'legal' || day.isLegalHoliday;
  const isMakeup = day.isMakeupWork;
  const isLunarFirst = day.lunar.lunarDay === 1;
  const hasMark = isLegal || isMakeup;

  const body = (
    <span
      className={cn(
        'flex aspect-square items-center justify-center rounded-sm text-[10px] leading-none',
        isLegal && 'bg-holiday-legal/10 text-holiday-legal',
        !isLegal && isMakeup && 'bg-holiday-makeup/30 text-gray-800',
        !hasMark && 'text-gray-700',
      )}
    >
      {dayOfMonth}
    </span>
  );

  if (hasMark || isLunarFirst) {
    const label = isLegal
      ? `${day.date} ${day.holidayName ?? '法定节假日'}`
      : isMakeup
        ? `${day.date} 调休补班`
        : `${day.date} 农历${day.lunar.monthZh}`;
    return (
      <Link
        href={`/calendar/${day.date.slice(0, 4)}/${day.date.slice(5, 7)}`}
        aria-label={label}
        className={cn('rounded-sm', FOCUS_RING)}
      >
        {body}
      </Link>
    );
  }
  return body;
}
