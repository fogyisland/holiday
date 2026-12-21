'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { fetchPay } from '@/lib/api';
import type { Day, DayType, PayInput, PayResult, SalaryPeriod } from '@holiday/shared';
import { ResultCard } from './ResultCard';
import { ResultTable } from './ResultTable';
import { RulesList } from './RulesList';
import { SaveRecordButton } from '@/components/auth/SaveRecordButton';

/** 三个输入框共用：节气表面色 + 统一焦点环。 */
const INPUT_CLASS = cn(
  'rounded border border-season-border bg-season-surface px-3 py-1.5 text-sm text-season-text',
  FOCUS_RING,
);

type Period = SalaryPeriod;

interface PayFormProps {
  initial: {
    period?: Period;
    baseSalary?: number;
    startDate: string;
    endDate: string;
  };
}

const PERIODS: ReadonlyArray<{ value: Period; label: string; prefix: string }> = [
  { value: 'monthly', label: '月薪', prefix: '¥' },
  { value: 'daily', label: '日薪', prefix: '¥/日' },
  { value: 'hourly', label: '小时工资', prefix: '¥/时' },
];

const TYPE_LABELS: Record<DayType, string> = {
  legal: '法定',
  rest: '休息',
  work: '工作',
};

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

function weekdayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const idx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAY_ZH[idx] ?? '';
}

/**
 * 生成起止日期范围内的占位日期清单（仅在后端 `/api/v1/days` 尚未返回或失败时兜底）。
 */
function buildFallbackDays(startDate: string, endDate: string): Day[] {
  if (!startDate || !endDate || endDate < startDate) return [];
  const [sy, sm, sd] = startDate.split('-').map(Number) as [number, number, number];
  const [ey, em, ed] = endDate.split('-').map(Number) as [number, number, number];
  const start = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  const out: Day[] = [];
  for (let cur = new Date(start); cur <= end && out.length < 366; cur.setUTCDate(cur.getUTCDate() + 1)) {
    const iso = cur.toISOString().slice(0, 10);
    const wd = cur.getUTCDay();
    const isWeekend = wd === 0 || wd === 6;
    out.push({
      date: iso,
      year: cur.getUTCFullYear(),
      isLegalHoliday: false,
      isObservedOff: isWeekend,
      isMakeupWork: false,
      holidayName: null,
      dayType: isWeekend ? 'rest' : 'work',
      payMultiplier: isWeekend ? 2 : 1,
      source: 'computed',
      sourceUrl: null,
      notes: null,
    });
  }
  return out;
}

/**
 * baseSalary 上限。一千万月薪已经覆盖绝大多数场景；超过这个值通常是误输入（科学计数法粘贴、单位错误等）。
 */
const MAX_BASE_SALARY = 10_000_000;

/**
 * 服务端一次最多接受的天数（`/api/v1/days` 与 `/api/v1/pay/calculate` 都是 366）。
 *
 * 超了服务端会回 400，界面上却只能看到一句没头没尾的「范围必须在 1-366 天」。
 */
const MAX_RANGE_DAYS = 366;

/**
 * 薪酬计算表单（客户端组件）。
 *
 * 选择开始日期与结束日期后，会自动列出区间内的全部日期（优先取 `/api/v1/days` 含法定假日与调休），
 * **默认全部勾选上班**，用户可手动取消未上班的日期，计算时仅统计已勾选的日期。
 */
export function PayForm({ initial }: PayFormProps) {
  const [period, setPeriod] = useState<Period>(initial.period ?? 'monthly');
  /**
   * 基础薪资的**原始输入字符串**。
   *
   * 早先这里存的是数字：清空输入框时被强制置 0，而受控值又会把 0 显示出来，
   * 于是用户根本没法「先清空再输入」——每次按退格都会跳回 "0"。
   * 改成存原始字符串后，空就是空（表示「还没输入」），
   * 数值校验挪到提交时再做。
   */
  const [baseSalaryInput, setBaseSalaryInput] = useState<string>(
    String(initial.baseSalary ?? 10000),
  );
  const [startDate, setStartDate] = useState<string>(initial.startDate);
  const [endDate, setEndDate] = useState<string>(initial.endDate);
  const [rangeDays, setRangeDays] = useState<Day[]>(() =>
    buildFallbackDays(initial.startDate, initial.endDate),
  );
  const [uncheckedDates, setUncheckedDates] = useState<Set<string>>(() => new Set());
  const [loadingDays, setLoadingDays] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PayResult | null>(null);
  /**
   * 产生当前结果时的输入快照。
   *
   * 只清空 result 会把「取消勾选上班日」这种**合法**的局部重算也一并清掉；
   * 用快照可以保留结果，同时明确指出它是否还对应现在的输入。
   */
  const [submittedInput, setSubmittedInput] = useState<PayInput | null>(null);

  const prefix = PERIODS.find((p) => p.value === period)?.prefix ?? '¥';

  /** 提交用的基础薪资数值（输入非法时是 NaN，提交时会报错拦住）。 */
  const baseSalary = useMemo(() => {
    const parsed = Number(baseSalaryInput);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }, [baseSalaryInput]);

  /** 当前日期区间的天数（含首尾）。 */
  const rangeDayCount = useMemo(() => {
    if (!startDate || !endDate || endDate < startDate) return 0;
    const from = Date.parse(`${startDate}T00:00:00Z`);
    const to = Date.parse(`${endDate}T00:00:00Z`);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
    return Math.round((to - from) / 86_400_000) + 1;
  }, [startDate, endDate]);

  /** 区间超过服务端上限：先在前端拦下来，别等点「计算」才回一句 400。 */
  const rangeTooLong = rangeDayCount > MAX_RANGE_DAYS;

  // 选择开始/结束日期时自动列出日期清单，并默认全部勾选上班。
  useEffect(() => {
    if (!startDate || !endDate || endDate < startDate) {
      setRangeDays([]);
      setLoadingDays(false);
      return;
    }
    // 跨度超限：直接说清楚，别再发请求（服务端只会回 400）。
    if (rangeTooLong) {
      setRangeDays([]);
      setUncheckedDates(new Set());
      setLoadingDays(false);
      return;
    }
    const fallback = buildFallbackDays(startDate, endDate);
    setRangeDays(fallback);
    setUncheckedDates(new Set());

    let cancelled = false;
    /** 服务端明确拒绝（而不是连不上）——两者的提示要分开说。 */
    let serverRejected = false;
    setLoadingDays(true);
    fetch(`/api/v1/days?from=${encodeURIComponent(startDate)}&to=${encodeURIComponent(endDate)}`)
      .then(async (res) => {
        if (!res.ok) {
          // 服务端拒绝了（比如区间超限）：明确提示，
          // 不能静默留着兜底日期——那是一份没有法定假日标记的假数据。
          serverRejected = true;
          const body = (await res.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          const detail = body?.error?.message ?? `HTTP ${res.status}`;
          throw new Error(`读取法定假日数据失败：${detail}`);
        }
        return (await res.json()) as { data?: Day[] };
      })
      .then((body: { data?: Day[] }) => {
        if (cancelled) return;
        if (body?.data && Array.isArray(body.data) && body.data.length > 0) {
          setRangeDays(body.data);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const reason =
          serverRejected && err instanceof Error
            ? err.message
            : '读取法定假日数据失败（连不上服务端）';
        setError(
          `${reason}；当前显示的是按星期几推算的兜底日期（没有法定假日标记），结果请自行核对。`,
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingDays(false);
      });

    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, rangeTooLong]);

  // 任一影响计算的输入变化后，旧结果就不能再当作当前输入的结果。
  // 这里不做「直接清空」：取消勾选上班日仍应能重算已提交的区间。
  const resultIsStale = useMemo(() => {
    if (!result || !submittedInput) return false;
    return (
      submittedInput.startDate !== startDate ||
      submittedInput.endDate !== endDate ||
      submittedInput.baseSalary !== baseSalary ||
      submittedInput.salaryPeriod !== period
    );
  }, [result, submittedInput, startDate, endDate, baseSalary, period]);

  const checkedCount = useMemo(
    () => rangeDays.filter((d) => !uncheckedDates.has(d.date)).length,
    [rangeDays, uncheckedDates],
  );
  const holidayCount = useMemo(
    () => rangeDays.filter((d) => d.dayType === 'legal').length,
    [rangeDays],
  );
  const restCount = useMemo(
    () => rangeDays.filter((d) => d.dayType === 'rest').length,
    [rangeDays],
  );

  // 根据勾选状态过滤最终展示与汇总结果。
  const filteredResult = useMemo<PayResult | null>(() => {
    if (!result) return null;
    if (uncheckedDates.size === 0) return result;
    const breakdown = result.breakdown.filter((row) => !uncheckedDates.has(row.date));
    const legalDays = breakdown.filter((r) => r.type === 'legal').length;
    const restDays = breakdown.filter((r) => r.type === 'rest').length;
    const workDays = breakdown.filter((r) => r.type === 'work').length;
    const totalPay = Math.round(breakdown.reduce((sum, r) => sum + r.pay, 0) * 100) / 100;
    return {
      ...result,
      breakdown,
      summary: {
        ...result.summary,
        totalDays: breakdown.length,
        legalDays,
        restDays,
        workDays,
        totalPay,
      },
    };
  }, [result, uncheckedDates]);

  function toggleDate(date: string): void {
    setUncheckedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  }

  function selectAll(): void {
    setUncheckedDates(new Set());
  }

  function selectNone(): void {
    setUncheckedDates(new Set(rangeDays.map((d) => d.date)));
  }

  function selectHolidaysAndRestOnly(): void {
    const next = new Set<string>();
    for (const d of rangeDays) {
      if (d.dayType === 'work') next.add(d.date);
    }
    setUncheckedDates(next);
  }

  function onSubmit(): void {
    if (!Number.isFinite(baseSalary) || baseSalary <= 0) {
      setError('请输入大于 0 的薪资');
      setResult(null);
      return;
    }
    if (baseSalary > MAX_BASE_SALARY) {
      setError(`薪资上限 ${MAX_BASE_SALARY.toLocaleString('zh-CN')}，请检查输入`);
      setResult(null);
      return;
    }
    if (endDate < startDate) {
      setError('结束日期不能早于开始日期');
      setResult(null);
      return;
    }
    // 服务端一次最多算 366 天；这里先拦下来，别让用户点完按钮只得到一句 400。
    if (rangeTooLong) {
      setError(`日期区间 ${rangeDayCount} 天，超过 ${MAX_RANGE_DAYS} 天的上限，请缩小范围`);
      setResult(null);
      return;
    }

    setSubmitting(true);
    setError(null);
    const payload: PayInput = {
      startDate,
      endDate,
      baseSalary,
      salaryPeriod: period,
    };
    fetchPay(payload)
      .then((res) => {
        setSubmittedInput(payload);
        setResult(res.data);
      })
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : '计算失败，请稍后重试';
        setError(msg);
        setResult(null);
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  function onReset(): void {
    setPeriod('monthly');
    setBaseSalaryInput(String(initial.baseSalary ?? 10000));
    setStartDate(initial.startDate);
    setEndDate(initial.endDate);
    setUncheckedDates(new Set());
    setError(null);
    setResult(null);
    setSubmittedInput(null);
  }

  function onSalaryChange(e: React.ChangeEvent<HTMLInputElement>): void {
    // 只存**原始字符串**：清空输入框时不能立刻被写回 "0"，
    // 否则用户没法「先清空再输入」。数值校验挪到提交时做。
    setBaseSalaryInput(e.target.value);
  }

  return (
    <>
      <Card>
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-sm text-gray-600">薪资周期</p>
            <div role="radiogroup" aria-label="薪资周期" className="flex gap-4">
              {PERIODS.map((p) => {
                const id = `period-${p.value}`;
                return (
                  <label key={p.value} htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      id={id}
                      type="radio"
                      name="period"
                      value={p.value}
                      checked={period === p.value}
                      onChange={() => setPeriod(p.value)}
                      className={FOCUS_RING}
                    />
                    {p.label}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="baseSalary" className="mb-2 block text-sm text-gray-600">
              基础薪资（{prefix}）
            </label>
            <input
              id="baseSalary"
              type="number"
              min={0}
              step="0.01"
              value={baseSalaryInput}
              onChange={onSalaryChange}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div>
              <label htmlFor="startDate" className="mb-2 block text-sm text-gray-600">
                开始日期
              </label>
              <input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="endDate" className="mb-2 block text-sm text-gray-600">
                结束日期
              </label>
              <input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {rangeTooLong && (
            <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
              日期区间 {rangeDayCount} 天，超过 {MAX_RANGE_DAYS} 天的上限，请缩小范围后再计算。
            </p>
          )}

          {rangeDays.length > 0 && (
            <div className="rounded-lg border border-season-border bg-season-bg/50 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-gray-700">
                  区间日期清单（默认全部勾选上班，可手动取消）：已选{' '}
                  <strong>{checkedCount}</strong> / {rangeDays.length} 天
                  {loadingDays ? '（同步节假日中…）' : `（含法定 ${holidayCount} 天、休息 ${restCount} 天）`}
                </p>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={selectAll}
                    className={cn(
                      'rounded border border-season-border bg-season-surface px-2 py-0.5 hover:border-season-accent',
                      FOCUS_RING,
                    )}
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={selectHolidaysAndRestOnly}
                    className={cn(
                      'rounded border border-season-border bg-season-surface px-2 py-0.5 hover:border-season-accent',
                      FOCUS_RING,
                    )}
                  >
                    仅节假日/休息日
                  </button>
                  <button
                    type="button"
                    onClick={selectNone}
                    className={cn(
                      'rounded border border-season-border bg-season-surface px-2 py-0.5 hover:border-season-accent',
                      FOCUS_RING,
                    )}
                  >
                    全不选
                  </button>
                </div>
              </div>
              <ul className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-2 md:grid-cols-3">
                {rangeDays.map((day) => {
                  const checked = !uncheckedDates.has(day.date);
                  return (
                    <li key={day.date}>
                      <label
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs transition',
                          checked
                            ? 'border-season-border bg-season-surface'
                            : 'border-dashed border-season-border bg-season-bg/60 text-gray-600 opacity-75',
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDate(day.date)}
                            className={FOCUS_RING}
                          />
                          <span className="font-mono">{day.date}</span>
                          <span className="text-gray-600">{weekdayOf(day.date)}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Badge variant={day.dayType}>
                            {day.holidayName ?? TYPE_LABELS[day.dayType]}
                          </Badge>
                          <span className="font-mono text-gray-600">×{day.payMultiplier}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="flex items-center gap-4">
            <Button
              type="button"
              onClick={onSubmit}
              disabled={submitting || rangeTooLong}
              aria-busy={submitting}
            >
              {submitting ? '计算中…' : '计算'}
            </Button>
            <button
              type="button"
              onClick={onReset}
              className={cn('rounded text-sm text-gray-600 underline hover:text-gray-700', FOCUS_RING)}
            >
              重置
            </button>
          </div>

          {error && (
            <p className="text-sm text-holiday-legal" role="alert">
              {error}
            </p>
          )}
        </div>
      </Card>

      {filteredResult && (
        <>
          {resultIsStale && (
            <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
              输入已修改，下面是上一次计算的结果，请重新计算。
              过期结果不能保存。
            </p>
          )}
          {!resultIsStale && (
            <div className="mt-4 flex justify-end">
              <SaveRecordButton
                kind="pay"
                title={`薪酬测算 ${submittedInput?.startDate ?? startDate} ~ ${submittedInput?.endDate ?? endDate}（${filteredResult.summary.totalPay.toFixed(2)} 元）`}
                input={{
                  period: submittedInput?.salaryPeriod ?? period,
                  baseSalary: submittedInput?.baseSalary ?? (Number.isFinite(baseSalary) ? baseSalary : 0),
                  startDate: submittedInput?.startDate ?? startDate,
                  endDate: submittedInput?.endDate ?? endDate,
                  uncheckedDates: Array.from(uncheckedDates),
                }}
                result={filteredResult.summary}
              />
            </div>
          )}
          <div className="mt-3">
            <ResultCard summary={filteredResult.summary} />
          </div>
          <div className="mt-4">
            <ResultTable breakdown={filteredResult.breakdown} />
          </div>
          <div className="mt-4">
            <RulesList rules={filteredResult.rulesApplied} />
          </div>
        </>
      )}
    </>
  );
}
