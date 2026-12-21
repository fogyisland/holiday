import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { WEEKDAY_LABELS, buildMonthCells } from '@/lib/calendar';
import type { CalendarDay } from '@/lib/api';

/**
 * 老黄历底部的「本月日历」小表。
 *
 * 纸质老黄历每年一版、印一整年，页脚就是当年 12 个月的总表；
 * 网页版对应的就是这个——一眼看到本月哪天是节日、哪天是节气，
 * 点一下就跳到那天的老黄历。
 *
 * 只标**法定假日**与**节气**（两类真正需要关注的日子），
 * 其余留白，否则整张表糊成一片红绿。
 */
export function LaohuangliMonthStrip({
  year,
  month,
  days,
  currentDate,
}: {
  year: number;
  month: number;
  days: CalendarDay[];
  currentDate: string;
}) {
  const cells = buildMonthCells(days);
  const monthLabel = `${year} 年 ${month} 月`;

  return (
    <section className="mt-8 rounded-lg border border-season-border bg-season-surface p-4">
      <h2 className="mb-3 text-lg font-bold">{monthLabel}日历</h2>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray-600">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label}>{label}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, index) =>
          day ? (
            <Link
              key={day.date}
              href={`/almanac/${day.date}`}
              aria-current={day.date === currentDate ? 'date' : undefined}
              className={cn(
                'flex min-h-[3.5rem] flex-col items-center justify-center rounded border px-1 py-1 text-center transition',
                day.date === currentDate
                  ? 'border-holiday-legal bg-holiday-legal/10'
                  : 'border-transparent hover:border-season-border',
                FOCUS_RING,
              )}
            >
              <span className="font-mono text-base leading-none">{Number(day.date.slice(8, 10))}</span>
              <span className="mt-0.5 text-[10px] leading-tight text-gray-700">
                {day.lunar.lunarDay === 1 ? day.lunar.monthZh : day.lunar.dayZh}
              </span>
              {day.solarTerm && (
                <span className="text-[10px] leading-tight text-holiday-yi">{day.solarTerm}</span>
              )}
              {day.holidayName && (
                <span className="text-[10px] leading-tight text-holiday-legal">{day.holidayName}</span>
              )}
            </Link>
          ) : (
            <div key={`pad-${index}`} />
          ),
        )}
      </div>
      <p className="mt-2 text-xs text-gray-600">
        红色为法定节假日、绿色为二十四节气；点击任意一天查看当天老黄历。
      </p>
    </section>
  );
}
