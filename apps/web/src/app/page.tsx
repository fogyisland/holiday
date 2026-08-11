import { TodaySnapshot } from '@/components/home/TodaySnapshot';
import { TodayAlmanac } from '@/components/home/TodayAlmanac';
import { UpcomingHolidays } from '@/components/home/UpcomingHolidays';
import { fetchAlmanac, fetchDays, fetchToday } from '@/lib/api';

export default async function HomePage() {
  const todayRes = await fetchToday().catch(() => null);
  if (!todayRes) {
    return <div className="p-8">暂无数据</div>;
  }

  const today = todayRes.data;
  const year = Number(today.date.slice(0, 4));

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
