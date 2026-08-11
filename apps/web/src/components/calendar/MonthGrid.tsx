import { DayCell } from './DayCell';
import type { Day } from '@holiday/shared';

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;

/**
 * Compute the weekday (0=Sun..6=Sat) for a given YYYY-MM-DD date string.
 * Uses UTC-midnight construction to avoid timezone off-by-one errors
 * (a `+08:00` timestamp read with `getUTCDay()` returns the previous day's index).
 */
function weekdayOf(yyyyMmDd: string): number {
  const [y, m, d] = yyyyMmDd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Number of days in a given (year, month). month is 1-based. */
function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * A month grid with a weekday header and a row of day cells. Each cell is
 * placed by its actual weekday, so unsorted or partial input renders
 * correctly. Days absent from `days` render as empty cells.
 */
export function MonthGrid({ year, month, days }: { year: number; month: number; days: Day[] }) {
  const byDate = new Map<string, Day>();
  for (const d of days) byDate.set(d.date, d);

  const firstDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const firstWeekday = weekdayOf(firstDate);
  const lastDay = daysInMonth(year, month);
  const monthName = `${year} 年 ${month} 月`;

  return (
    <div>
      <h3 className="mb-2 text-center text-sm font-semibold">{monthName}</h3>
      <div className="grid grid-cols-7 gap-0.5">
        {WEEKDAY_LABELS.map((w) => (
          <div key={w} className="text-center text-xs text-gray-500">{w}</div>
        ))}
        {Array.from({ length: firstWeekday }, (_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: lastDay }, (_, i) => {
          const day = i + 1;
          const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const d = byDate.get(date);
          return d ? <DayCell key={date} day={d} /> : <div key={date} />;
        })}
      </div>
    </div>
  );
}
