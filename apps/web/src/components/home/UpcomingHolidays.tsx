import { Card } from '@/components/ui/Card';
import type { Day } from '@holiday/shared';

interface HolidayWindow {
  name: string;
  start: string;
  end: string;
}

/**
 * Walk date-sorted days and start a new group whenever:
 *  - the holiday name changes, OR
 *  - the date is not the day after the previous one (non-contiguous run).
 * Assumes `days` is sorted ascending by date.
 */
function groupContiguous(days: Day[]): HolidayWindow[] {
  const groups: HolidayWindow[] = [];
  let current: HolidayWindow | null = null;
  let prevDate: string | null = null;

  for (const d of days) {
    if (!d.holidayName || !d.isLegalHoliday) continue;

    const isNextDay =
      prevDate !== null && isOneDayAfter(prevDate, d.date);
    const sameName = current !== null && current.name === d.holidayName;

    if (current && sameName && isNextDay) {
      current.end = d.date;
    } else {
      current = { name: d.holidayName, start: d.date, end: d.date };
      groups.push(current);
    }
    prevDate = d.date;
  }
  return groups;
}

function isOneDayAfter(prev: string, curr: string): boolean {
  const a = new Date(`${prev}T00:00:00+08:00`).getTime();
  const b = new Date(`${curr}T00:00:00+08:00`).getTime();
  return b - a === 86_400_000;
}

export function UpcomingHolidays({ days }: { days: Day[] }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const groups = groupContiguous(sorted).filter((h) => h.end >= today).slice(0, 5);

  return (
    <Card>
      <h3 className="mb-3 text-lg font-semibold">即将到来的假期</h3>
      <ul className="space-y-2">
        {groups.map((h) => (
          <li key={`${h.name}-${h.start}`} className="flex justify-between border-b pb-2 text-sm">
            <span>{h.name}</span>
            <span className="text-gray-500">{h.start} ~ {h.end}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
