'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDayCell } from './CalendarDayCell';
import { CalendarDetail } from './CalendarDetail';
import { buildMonthCells, WEEKDAY_LABELS } from '@/lib/calendar';
import type { CalendarDay, CalendarDayDetailResponse } from '@/lib/api';

/**
 * 万年历月视图（客户端部分）。
 *
 * 分工：
 * - **月历格子**由服务端渲染（首屏 HTML 里就有完整日历，搜索引擎可读）；
 * - **当日详情**按需在浏览器里取——点哪天取哪天，不必整页重载。
 *
 * 详情请求打的是**同源**的 `/api/v1/calendar/day?date=...`，
 * 由 `app/api/v1/[...path]/route.ts` 代理到 Fastify。这样浏览器侧
 * 不需要知道后端地址，也不会触发跨域预检。
 */
export function CalendarExplorer({
  days,
  initialDate,
}: {
  days: CalendarDay[];
  /** 首次选中并自动载入详情的日期（通常是今天，落在本月时）。 */
  initialDate: string | null;
}) {
  const [selected, setSelected] = useState<string | null>(initialDate);
  const [detail, setDetail] = useState<CalendarDayDetailResponse['data'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cells = useMemo(() => buildMonthCells(days), [days]);

  const load = useCallback(async (date: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/calendar/day?date=${encodeURIComponent(date)}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message ?? `请求失败（${res.status}）`);
      }
      const body = (await res.json()) as CalendarDayDetailResponse;
      setDetail(body.data);
    } catch (err) {
      setDetail(null);
      setError(err instanceof Error ? err.message : '载入失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialDate) void load(initialDate);
  }, [initialDate, load]);

  const onSelect = useCallback(
    (date: string) => {
      setSelected(date);
      void load(date);
    },
    [load],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray-600">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="pb-1">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, index) =>
            day ? (
              <CalendarDayCell
                key={day.date}
                day={day}
                selected={selected === day.date}
                onSelect={onSelect}
              />
            ) : (
              <div key={`pad-${index}`} className="aspect-square" aria-hidden="true" />
            ),
          )}
        </div>
      </div>
      <CalendarDetail detail={detail} loading={loading} error={error} />
    </div>
  );
}
