import type { Metadata } from 'next';
import { TodaySnapshot } from '@/components/home/TodaySnapshot';
import { TodayAlmanac } from '@/components/home/TodayAlmanac';
import { UpcomingHolidays } from '@/components/home/UpcomingHolidays';
import { fetchAlmanac, fetchDays, fetchToday } from '@/lib/api';

/**
 * 首页刻意不套 layout 的 `template`：首页标题本身就含站名，
 * 套完会变成「… 节假日 · 节假日」。给 `title` 传字符串会自动套 template，
 * 所以这里用 `absolute` 显式覆盖。
 */
export const metadata: Metadata = {
  title: { absolute: '节假日 · 中国节假日 黄历 星座 薪酬' },
  description:
    '查看中国法定节假日安排、每日黄历宜忌、十二星座运势，并按《劳动法》估算节假日薪酬。',
};

export default async function HomePage() {
  const todayRes = await fetchToday().catch(() => null);
  if (!todayRes) {
    return <div className="p-8">暂无数据</div>;
  }

  const today = todayRes.data;
  const year = today.year;

  const [almanacRes, daysRes] = await Promise.all([
    fetchAlmanac(today.date).catch(() => null),
    fetchDays(year).catch(() => null),
  ]);

  return (
    <div className="mx-auto max-w-6xl p-4">
      <TodaySnapshot
        today={today}
        weekday={today.weekday}
        nextHoliday={today.nextHoliday}
      />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <TodayAlmanac almanac={almanacRes?.data[0] ?? null} />
        {daysRes && <UpcomingHolidays days={daysRes.data} />}
      </div>
    </div>
  );
}
