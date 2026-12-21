import { cn } from '@/lib/utils';
import type { AlmanacDetail, CalendarDay } from '@/lib/api';

/**
 * 标准「老黄历」版面。
 *
 * 目标读者是用它查日子的人——多数是上了年纪、习惯纸质老黄历的人。
 * 所以版式照搬老黄历的规矩，而不是网页的"卡片流"：
 *
 * 1. **日期头最大**：公历日期 → 星期 → 农历 → 干支生肖，一眼扫完；
 * 2. **宜忌左右两栏、字大**，是整页最重要的信息；
 * 3. **吉神方位三格并排**，财神/喜神/福神是查日子的第二个高频需求；
 * 4. 下面依次是**值神/星宿/纳音/胎神**、**吉神宜趋/凶煞宜忌**、**彭祖百忌**；
 * 5. 字号整体比站内其它页面大一档，标题用"老黄历"的说法而不是"黄历"。
 *
 * 数据来自 `/api/v1/calendar/day`：带纳音、值神、煞方位、分天干地支的彭祖百忌，
 * 比只给宜忌的老接口完整。
 */

/** 传统称谓：把公历日期拆成"X年X月X日"。 */
function solarHeading(date: string): { year: string; month: string; day: string } {
  const [year, month, day] = date.split('-');
  return { year: `${year} 年`, month: `${Number(month)} 月`, day: `${Number(day)} 日` };
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'];

export function Laohuangli({
  day,
  almanac,
}: {
  day: CalendarDay;
  almanac: AlmanacDetail;
}) {
  const heading = solarHeading(day.date);
  const lunar = day.lunar;
  const weekday = WEEKDAY_CN[weekdayIndex(day.date)] ?? '';

  const festivals = [...(day.festivals ?? []), ...(day.otherFestivals ?? [])];
  const markers = [day.solarTerm, day.holidayName, ...festivals].filter(
    (v): v is string => typeof v === 'string' && v.length > 0,
  );

  return (
    <article className="rounded-xl border-2 border-holiday-legal/30 bg-season-surface">
      {/* 日期头 */}
      <header className="border-b-2 border-holiday-legal/30 px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="text-3xl font-bold sm:text-4xl">
            {heading.year}
            {heading.month}
            {heading.day}
          </p>
          <p className="text-xl font-semibold">星期{weekday}</p>
          <p className="text-2xl font-bold text-holiday-legal">
            农历{lunar.monthZh}
            {lunar.dayZh}
            {lunar.isLeapMonth ? '（闰月）' : ''}
          </p>
        </div>
        <p className="mt-2 text-base text-gray-700">
          {lunar.ganzhiYear}（{lunar.shengXiao}）年 {lunar.ganzhiMonth}月 {lunar.ganzhiDay}日
          　{almanac.chong}
        </p>
        {markers.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-2 text-sm">
            {markers.map((marker) => (
              <span
                key={marker}
                className="rounded bg-holiday-legal/10 px-2 py-0.5 font-medium text-holiday-legal"
              >
                {marker}
              </span>
            ))}
          </p>
        )}
      </header>

      {/* 宜忌 + 吉神方位 */}
      <div className="grid gap-0 border-b border-season-border md:grid-cols-3">
        <section className="border-b border-season-border p-5 md:border-b-0 md:border-r">
          <SectionTitle tone="yi">宜</SectionTitle>
          <ul className="mt-2 space-y-1 text-lg leading-relaxed text-holiday-yi">
            {almanac.yi.map((item) => (
              <li key={item}>{item}</li>
            ))}
            {almanac.yi.length === 0 && <li className="text-gray-600">—</li>}
          </ul>
        </section>

        <section className="border-b border-season-border p-5 md:border-b-0 md:border-r">
          <SectionTitle tone="ji">忌</SectionTitle>
          <ul className="mt-2 space-y-1 text-lg leading-relaxed text-holiday-ji">
            {almanac.ji.map((item) => (
              <li key={item}>{item}</li>
            ))}
            {almanac.ji.length === 0 && <li className="text-gray-600">—</li>}
          </ul>
        </section>

        <section className="p-5">
          <SectionTitle>吉神方位</SectionTitle>
          <div className="mt-3 space-y-3">
            <Position label="财神" value={almanac.caiShen} />
            <Position label="喜神" value={almanac.xiShen} />
            <Position label="福神" value={almanac.fuShen} />
          </div>
        </section>
      </div>

      {/* 值神 / 星宿 / 纳音 / 胎神 */}
      <section className="grid gap-x-6 gap-y-2 border-b border-season-border p-5 text-base sm:grid-cols-2">
        <Field label="值神" value={`${almanac.zhiXing}（${almanac.tianShen}·${almanac.tianShenType}·${almanac.tianShenLuck}）`} />
        <Field label="星宿" value={almanac.xiu} />
        <Field label="纳音" value={almanac.naYin} />
        <Field label="胎神方位" value={almanac.sha} />
      </section>

      {/* 吉神宜趋 / 凶煞宜忌 */}
      <section className="grid gap-0 border-b border-season-border md:grid-cols-2">
        <div className="border-b border-season-border p-5 md:border-b-0 md:border-r">
          <SectionTitle tone="yi">吉神宜趋</SectionTitle>
          <p className="mt-2 text-base leading-relaxed text-gray-800">
            {almanac.jiShen.length > 0 ? almanac.jiShen.join('　') : '—'}
          </p>
        </div>
        <div className="p-5">
          <SectionTitle tone="ji">凶煞宜忌</SectionTitle>
          <p className="mt-2 text-base leading-relaxed text-gray-800">
            {almanac.xiongSha.length > 0 ? almanac.xiongSha.join('　') : '—'}
          </p>
        </div>
      </section>

      {/* 彭祖百忌 */}
      <section className="p-5">
        <SectionTitle>彭祖百忌</SectionTitle>
        <dl className="mt-2 space-y-1 text-base">
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-600">天干</dt>
            <dd className="text-gray-900">{almanac.pengZuGan || '—'}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-600">地支</dt>
            <dd className="text-gray-900">{almanac.pengZuZhi || '—'}</dd>
          </div>
        </dl>
      </section>
    </article>
  );
}

/** 区块小标题。`tone` 决定是否用宜/忌的语义色。 */
function SectionTitle({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: 'yi' | 'ji';
}) {
  return (
    <h2
      className={cn(
        'inline-block border-b-2 pb-0.5 text-xl font-bold',
        tone === 'yi' && 'border-holiday-yi text-holiday-yi',
        tone === 'ji' && 'border-holiday-ji text-holiday-ji',
        !tone && 'border-season-accent text-gray-900',
      )}
    >
      {children}
    </h2>
  );
}

/** 吉神方位格：标签小、方位大。 */
function Position({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-season-border pb-2 last:border-b-0 last:pb-0">
      <span className="text-base text-gray-600">{label}</span>
      <span className="text-2xl font-bold text-holiday-legal">{value || '—'}</span>
    </div>
  );
}

/** 键值行。 */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-gray-600">{label}</span>
      <span className="text-gray-900">{value || '—'}</span>
    </div>
  );
}

/** 星期几（0=周日）。用 UTC 午夜，避免本地时区把日期挪走。 */
function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
