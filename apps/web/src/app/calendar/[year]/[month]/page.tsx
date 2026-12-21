import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CalendarExplorer } from '@/components/calendar/perpetual/CalendarExplorer';
import { CalendarToolbar } from '@/components/calendar/perpetual/CalendarToolbar';
import { fetchCalendar, fetchHolidayRanges } from '@/lib/api';
import { tryLoad } from '@/lib/errors';
import { UpstreamUnavailable } from '@/components/common/UpstreamUnavailable';
import {
  CALENDAR_MAX_YEAR,
  CALENDAR_MIN_YEAR,
  isSupportedCalendarYear,
} from '@/lib/calendar';
import { todayInShanghai } from '@/lib/date';

/**
 * 万年历月视图。
 *
 * 数据全部来自 API 的 `/calendar?year=&month=`：公历与农历、干支、生肖、
 * 节气、法定假日标记一次取齐，页面不再拼装多份数据。
 *
 * 缓存：年份与月份是确定值，走 1 天 + 7 天 stale 的长缓存。
 * 今天的日期只用于「回到今天」的链接与默认选中项——它不参与数据本身，
 * 所以不会让页面内容随时间变旧。
 */
export const revalidate = 86400;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ year: string; month: string }>;
}): Promise<Metadata> {
  const { year, month } = await params;
  if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) {
    return { title: '万年历' };
  }
  const y = Number(year);
  const m = Number(month);
  if (!isSupportedCalendarYear(y) || m < 1 || m > 12) {
    return { title: '万年历' };
  }
  return {
    title: `${y} 年 ${m} 月万年历`,
    description:
      `${y} 年 ${m} 月万年历：公历与农历对照、干支、生肖、24 节气与法定节假日标记，` +
      '支持 1900–2100 年任意年月。',
  };
}

export default async function CalendarMonthPage({
  params,
}: {
  params: Promise<{ year: string; month: string }>;
}) {
  const { year, month } = await params;
  if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) {
    notFound();
  }
  const yearNum = Number(year);
  const monthNum = Number(month);
  if (!isSupportedCalendarYear(yearNum) || monthNum < 1 || monthNum > 12) {
    notFound();
  }

  // 主数据取不到就渲染降级面板；确实没有数据才 404。
  const res = await tryLoad(fetchCalendar(yearNum, monthNum));
  if (!res) {
    return (
      <div className="mx-auto max-w-6xl p-4 py-8">
        <UpstreamUnavailable />
      </div>
    );
  }
  if (res.data.days.length === 0) {
    notFound();
  }

  const today = todayInShanghai();
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  // 只有当月包含今天时，才默认选中今天；否则默认选 1 号。
  const initialDate =
    todayYear === yearNum && todayMonth === monthNum ? today : res.data.days[0]!.date;

  // 法定假期区段是**补充信息**：它取不到时页面主体（月历）仍然可用，
  // 所以这里允许静默降级为「不显示这一段」。这是全站少数几处合理的
  // `.catch(() => null)` —— 主数据绝不能这么干。
  const ranges = await fetchHolidayRanges(yearNum).catch(() => null);

  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <div className="mb-4">
        <h1 className="mb-1 text-2xl font-bold">万年历</h1>
        <p className="text-sm text-gray-700">
          公历与农历逐日对照，含干支、生肖、24 节气与法定节假日标记。数据覆盖 1900–2100 年。
        </p>
      </div>

      <div className="mb-4">
        <CalendarToolbar
          year={yearNum}
          month={monthNum}
          minYear={CALENDAR_MIN_YEAR}
          maxYear={CALENDAR_MAX_YEAR}
          today={today}
        />
      </div>

      <CalendarExplorer days={res.data.days} initialDate={initialDate} />

      {res.data.solarTerms.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-semibold">本月节气</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {res.data.solarTerms.map((term) => (
              <li
                key={term.date}
                className="rounded border border-season-border bg-season-surface px-3 py-1"
              >
                <span className="font-mono text-gray-600">{term.date}</span>{' '}
                <span className="font-semibold">{term.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ranges && ranges.data.holidays.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-semibold">{yearNum} 年法定假期</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ranges.data.holidays.map((holiday) => (
              <li
                key={`${holiday.name}-${holiday.start}`}
                className="rounded border border-season-border bg-season-surface px-3 py-2 text-sm"
              >
                <span className="font-semibold">{holiday.name}</span>{' '}
                <span className="font-mono text-gray-600">
                  {holiday.start === holiday.end
                    ? holiday.start
                    : `${holiday.start} ~ ${holiday.end}`}
                </span>
                <span className="ml-2 text-gray-600">{holiday.days} 天</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gray-600">
            {ranges.data.fromDatabase
              ? '本年假期来自国务院公告收录数据。'
              : '本年暂无公告收录数据，假期由规则引擎推算，仅供参考，请以国务院公告为准。'}
          </p>
        </section>
      )}
    </div>
  );
}
