import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { DatePicker } from '@/components/ui/DatePicker';
import { shiftMonth, monthStart } from '@/lib/calendar';

/**
 * 老黄历的翻页条。
 *
 * 老黄历的使用习惯是「一天一天往后翻」，所以最显眼的位置放
 * **前一天 / 今天 / 后一天**；月份切换放在次要位置；
 * 日期选择器留给想直接跳到某一天的人。
 */
export function LaohuangliNav({
  date,
  today,
}: {
  /** 当前查看的日期 `YYYY-MM-DD`。 */
  date: string;
  /** 今天 `YYYY-MM-DD`。 */
  today: string;
}) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const yesterday = shiftDays(date, -1);
  const tomorrow = shiftDays(date, 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <NavLink href={`/almanac/${yesterday}`} label="◀ 前一天" />
        <NavLink href={`/almanac/${today}`} label="今天" highlight={date === today} />
        <NavLink href={`/almanac/${tomorrow}`} label="后一天 ▶" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <NavLink href={`/almanac/${monthStart(prev.year, prev.month)}`} label={`${prev.year}年${prev.month}月`} />
        <NavLink href={`/almanac/${monthStart(next.year, next.month)}`} label={`${next.year}年${next.month}月`} />
        <DatePicker value={date} basePath="/almanac" />
      </div>
    </div>
  );
}

function NavLink({
  href,
  label,
  highlight,
}: {
  href: string;
  label: string;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded border px-3 py-1.5 text-base transition',
        highlight
          ? 'border-holiday-legal bg-holiday-legal/10 font-semibold text-holiday-legal'
          : 'border-season-border hover:border-season-accent',
        FOCUS_RING,
      )}
    >
      {label}
    </Link>
  );
}

/** 日期加减天数，按日历日计算。 */
function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return shifted.toISOString().slice(0, 10);
}
