import { MonthGrid } from './MonthGrid';
import type { Day } from '@holiday/shared';

/**
 * A 12-month grid layout for a single year. Each month is rendered as its
 * own MonthGrid so missing days within a month produce empty cells in the
 * correct weekday column.
 */
export function YearCalendar({ year, days }: { year: number; days: Day[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
        const monthStr = String(month).padStart(2, '0');
        const monthDays = days.filter((d) => d.date.startsWith(`${year}-${monthStr}-`));
        return <MonthGrid key={month} year={year} month={month} days={monthDays} />;
      })}
    </div>
  );
}
