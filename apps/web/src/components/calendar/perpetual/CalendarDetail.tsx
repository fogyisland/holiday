import { cn } from '@/lib/utils';
import type { CalendarDayDetailResponse } from '@/lib/api';

/**
 * 万年历右侧的当日详情面板。
 *
 * 信息密度按「先看什么」的顺序排：公历与农历 → 性质与倍数 → 宜忌 →
 * 冲煞方位 → 吉神凶煞 → 彭祖百忌与纳音。前面是大多数人真正会看的，
 * 后面是需要时再查的。
 */
export function CalendarDetail({
  detail,
  loading,
  error,
}: {
  detail: CalendarDayDetailResponse['data'] | null;
  loading: boolean;
  error: string | null;
}) {
  if (loading) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-4 text-sm text-gray-600">
        正在载入当日详情…
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-holiday-legal/40 bg-season-surface p-4 text-sm text-holiday-legal"
      >
        {error}
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-4 text-sm text-gray-600">
        选择左侧任意一天，查看当天的农历、宜忌与冲煞。
      </div>
    );
  }

  const { day, almanac } = detail;
  const lunar = day.lunar;

  return (
    <div className="rounded-lg border border-season-border bg-season-surface p-4">
      <div className="border-b border-season-border pb-3">
        <p className="font-mono text-2xl font-bold">{day.date}</p>
        <p className="text-sm text-gray-700">
          {day.weekdayZh} · 农历{lunar.monthZh}
          {lunar.dayZh}
          {lunar.isLeapMonth ? '（闰月）' : ''}
        </p>
        <p className="mt-1 text-sm text-gray-700">
          {lunar.ganzhiYear}年 {lunar.ganzhiMonth}月 {lunar.ganzhiDay}日 · 生肖{lunar.shengXiao}
          {day.solarTerm ? ` · ${day.solarTerm}` : ''}
        </p>
        <p className="mt-2 flex flex-wrap gap-2 text-xs">
          <span className="rounded bg-season-bg px-2 py-0.5 text-gray-700">
            {day.dayType === 'legal' ? '法定节假日' : day.dayType === 'rest' ? '休息日' : '工作日'}
          </span>
          <span className="rounded bg-season-bg px-2 py-0.5 text-gray-700">
            工资倍数 {day.payMultiplier}×
          </span>
          {day.holidayName && (
            <span className="rounded bg-holiday-legal/10 px-2 py-0.5 text-holiday-legal">
              {day.holidayName}
            </span>
          )}
          {day.isMakeupWork && (
            <span className="rounded bg-holiday-makeup/30 px-2 py-0.5 text-gray-800">
              调休补班
            </span>
          )}
          <span className="rounded bg-season-bg px-2 py-0.5 text-gray-700">
            来源 {day.fromDatabase ? '公告/数据库' : '规则引擎'}
          </span>
        </p>
      </div>

      <DetailRow title="宜" items={almanac.yi} tone="yi" />
      <DetailRow title="忌" items={almanac.ji} tone="ji" />

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <Term label="冲煞" value={almanac.chong} />
        <Term label="星宿" value={almanac.xiu} />
        <Term label="喜神方位" value={almanac.xiShen} />
        <Term label="福神方位" value={almanac.fuShen} />
        <Term label="财神方位" value={almanac.caiShen} />
        <Term label="纳音" value={almanac.naYin} />
        <Term label="值神" value={`${almanac.zhiXing}（${almanac.tianShen}·${almanac.tianShenLuck}）`} />
        <Term label="煞方位" value={almanac.sha} />
      </dl>

      {almanac.jiShen.length > 0 && <DetailRow title="吉神宜趋" items={almanac.jiShen} tone="yi" />}
      {almanac.xiongSha.length > 0 && <DetailRow title="凶煞宜忌" items={almanac.xiongSha} tone="ji" />}

      {(almanac.pengZuGan || almanac.pengZuZhi) && (
        <div className="mt-3 border-t border-season-border pt-3 text-sm">
          <p className="mb-1 font-semibold">彭祖百忌</p>
          {almanac.pengZuGan && <p className="text-gray-700">{almanac.pengZuGan}</p>}
          {almanac.pengZuZhi && <p className="text-gray-700">{almanac.pengZuZhi}</p>}
        </div>
      )}

      {(lunar.festivals.length > 0 || lunar.otherFestivals.length > 0) && (
        <div className="mt-3 border-t border-season-border pt-3 text-sm">
          <p className="mb-1 font-semibold">节日</p>
          <p className="text-gray-700">{[...lunar.festivals, ...lunar.otherFestivals].join(' · ')}</p>
        </div>
      )}

      <p className="mt-4 text-xs text-gray-600">黄历与星座内容仅供文化参考，不作为决策依据。</p>
    </div>
  );
}

function DetailRow({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: 'yi' | 'ji';
}) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="mb-1 text-sm font-semibold">{title}</p>
      <p
        className={cn('text-sm leading-relaxed', tone === 'yi' ? 'text-holiday-yi' : 'text-holiday-ji')}
      >
        {items.join('　')}
      </p>
    </div>
  );
}

function Term({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-gray-600">{label}</dt>
      <dd className="text-gray-900">{value || '—'}</dd>
    </div>
  );
}
