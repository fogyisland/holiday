import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { shiftMonth, monthLabel, monthPath } from '@/lib/calendar';

/**
 * 万年历的年月导航条。
 *
 * 全部用 `Link` 而不是客户端路由跳转：换月是一次**新的 URL**，
 * 让搜索引擎能抓到每一个年月的页面，也让「后退」按钮行为符合预期。
 */
export function CalendarToolbar({
  year,
  month,
  minYear,
  maxYear,
  today,
}: {
  year: number;
  month: number;
  minYear: number;
  maxYear: number;
  /** 今天的 ISO 日期，用于「回到今天」。 */
  today: string;
}) {
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        {prev.year >= minYear && (
          <NavLink href={monthPath(prev.year, prev.month)} label="‹ 上月" />
        )}
        <span className="px-2 font-mono text-lg font-bold">{monthLabel(year, month)}</span>
        {next.year <= maxYear && (
          <NavLink href={monthPath(next.year, next.month)} label="下月 ›" />
        )}
      </div>
      <div className="flex items-center gap-2">
        {(todayYear !== year || todayMonth !== month) && (
          <NavLink href={monthPath(todayYear, todayMonth)} label="回到今天" />
        )}
        <NavLink href={`/calendar/${year}`} label="整年视图" />
        <NavLink href="/calendar/1900" label="1900" />
        <NavLink href="/calendar/2100" label="2100" />
      </div>
    </div>
  );
}

function NavLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded border border-season-border px-3 py-1 text-sm transition hover:border-season-accent',
        FOCUS_RING,
      )}
    >
      {label}
    </Link>
  );
}
