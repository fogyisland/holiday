'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { SpreadsheetImporter } from '@/components/import/SpreadsheetImporter';
import { sheetToStaff, type StaffColumn } from '@/lib/staffImport';
import { SaveRecordButton } from '@/components/auth/SaveRecordButton';
import { fetchCurrentUser } from '@/lib/authClient';

/**
 * 人事排班界面。
 *
 * 左侧是**人员名单与条件**（可增删改），右侧是**生成出来的月度排班表**。
 * 名单与条件都是本地编辑的——排班这种事，数据敏感度高，
 * 不该在提交之前就上传到服务器；只有点「生成排班」时才把参数发出去。
 */

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

interface Staff {
  id: string;
  name: string;
  role: string;
  weeklyRestDays: number[];
  maxConsecutiveDays: number;
  /** 可能缺失：示例名单里没带这个字段。 */
  unavailableDates?: string[];
}

interface Shift {
  id: string;
  name: string;
  start: string;
  end: string;
}

interface Assignment {
  date: string;
  shiftId: string;
  staffId: string;
}

interface ScheduleResult {
  assignments: Assignment[];
  summary: Array<{
    staffId: string;
    name: string;
    workDays: number;
    restDays: number;
    byShift: Record<string, number>;
    weekendWorkDays: number;
    holidayWorkDays: number;
  }>;
  shortages: Array<{ date: string; shiftId: string; missing: number }>;
  violations: Array<{ staffId: string; date: string; reason: string }>;
  warnings: string[];
}

export function ShiftScheduler() {
  const [month, setMonth] = useState('');
  const [staff, setStaff] = useState<Staff[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 假日列表单独取数失败时的提示（与主错误分开，别把两者混成一个）。 */
  const [holidayError, setHolidayError] = useState<string | null>(null);
  /** 已经取过假日的月份，避免初次加载后再重复拉一次。 */
  const loadedMonthRef = useRef<string | null>(null);
  /** 登录态：只有登录用户才给「保存到个人中心」的按钮。 */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  // 登录态只影响是否给保存按钮，读一次就够（与顶栏、登录引导条共用同一个请求）。
  useEffect(() => {
    let cancelled = false;
    void fetchCurrentUser()
      .then((user) => {
        if (!cancelled) setSignedIn(user !== null);
      })
      .catch(() => {
        if (!cancelled) setSignedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 起手：拉一份示例名单（含当月法定假日）过来直接改。
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/schedule/sample')
      .then((res) => res.json())
      .then((body: { data?: { month: string; staff: Staff[]; shifts: Shift[]; constraints?: { holidays?: string[] } } }) => {
        if (cancelled || !body.data) return;
        setMonth(body.data.month);
        setStaff(body.data.staff);
        setShifts(body.data.shifts);
        setHolidays(body.data.constraints?.holidays ?? []);
        loadedMonthRef.current = body.data.month;
      })
      .catch(() => {
        if (!cancelled) setError('读取示例名单失败，可手工添加人员');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * 换月份后必须重新取该月的法定假日。
   *
   * 排班算法靠这份列表避让法定假日（`constraints.allowHolidayWork: false`），
   * 沿用上个月的假日会造成**静默的错误结果**：
   * 新月份的法定假日被排上人，上个月的假日反被当成休息日浪费，
   * 界面上却毫无提示——这是全站唯一会产出错误业务数据的缺陷。
   *
   * 后端本来就支持按月取（`GET /api/v1/schedule/sample?month=YYYY-MM`），
   * 过去前端没传这个参数。
   */
  useEffect(() => {
    if (!month || loadedMonthRef.current === month) return;
    let cancelled = false;
    fetch(`/api/v1/schedule/sample?month=${encodeURIComponent(month)}`)
      .then((res) => res.json())
      .then((body: { data?: { constraints?: { holidays?: string[] } } }) => {
        if (cancelled) return;
        loadedMonthRef.current = month;
        setHolidayError(null);
        setHolidays(body.data?.constraints?.holidays ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setHolidayError(`读取 ${month} 的法定假日失败，排班结果可能不准确，请人工核对。`);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const days = useMemo(() => {
    if (!month) return [];
    const [y, m] = month.split('-').map(Number) as [number, number];
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  }, [month]);

  const byDate = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of result?.assignments ?? []) {
      const list = map.get(a.date) ?? [];
      list.push(a);
      map.set(a.date, list);
    }
    return map;
  }, [result]);

  const shiftById = useMemo(() => new Map(shifts.map((s) => [s.id, s])), [shifts]);

  const generate = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/schedule/month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month,
          staff: staff.map((s) => ({
            id: s.id,
            name: s.name,
            role: s.role || undefined,
            weeklyRestDays: s.weeklyRestDays,
            maxConsecutiveDays: s.maxConsecutiveDays || undefined,
            unavailableDates: s.unavailableDates,
          })),
          shifts,
          constraints: { holidays, allowHolidayWork: false, preferConsecutive: true },
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: ScheduleResult;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `排班失败（${res.status}）`);
      }
      setResult(body.data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : '排班失败');
    } finally {
      setBusy(false);
    }
  }, [month, staff, shifts, holidays]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      {/* 名单与条件 */}
      <div className="space-y-4">
        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <div className="flex items-end gap-2">
            <label className="block flex-1 text-sm">
              <span className="mb-1 block font-medium">排班月份</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <button
              type="button"
              onClick={() => void generate()}
              disabled={busy || !month || staff.length === 0}
              className={cn(
                'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60',
                FOCUS_RING,
              )}
            >
              {busy ? '排班中…' : '生成排班'}
            </button>
          </div>
          <p className="mt-2 text-xs text-gray-600">
            本月法定假日 {holidays.length} 天已自动排除（{holidays.join('、') || '无'}）。
          </p>
          {holidayError && (
            <p role="alert" className="mt-2 text-xs text-holiday-legal">
              {holidayError}
            </p>
          )}
          <div className="mt-3">
            {signedIn ? (
              <SaveRecordButton
                kind="schedule"
                title={`排班方案 ${month || '未选择月份'}（${staff.length} 位员工 · ${shifts.length} 个班次）`}
                input={{ month, staff, shifts, holidays }}
                result={result?.summary ?? null}
              />
            ) : signedIn === false ? (
              <p className="text-xs text-gray-600">
                登录后可把这份排班方案与人员配置保存到个人中心。
              </p>
            ) : null}
          </div>
        </section>

        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-bold">人员名单</h2>
            <button
              type="button"
              onClick={() =>
                setStaff((prev) => {
                  const maxNum = prev.reduce((max, item) => {
                    const n = Number(item.id.replace(/^s/, ''));
                    return Number.isFinite(n) ? Math.max(max, n) : max;
                  }, 0);
                  const next = maxNum + 1;
                  return [
                    ...prev,
                    {
                      id: `s${next}`,
                      name: `员工${next}`,
                      role: '',
                      weeklyRestDays: [],
                      maxConsecutiveDays: 6,
                      unavailableDates: [],
                    },
                  ];
                })
              }
              className={cn(
                'rounded border border-season-border px-3 py-1 text-sm transition hover:border-season-accent',
                FOCUS_RING,
              )}
            >
              添加人员
            </button>
          </div>

          <ul className="space-y-3">
            {staff.map((person, index) => (
              <li key={person.id} className="rounded border border-season-border p-3">
                <div className="flex gap-2">
                  <input
                    value={person.name}
                    onChange={(e) =>
                      setStaff((prev) =>
                        prev.map((p, i) => (i === index ? { ...p, name: e.target.value } : p)),
                      )
                    }
                    className={INPUT_CLASS}
                    aria-label="姓名"
                  />
                  <input
                    value={person.role}
                    onChange={(e) =>
                      setStaff((prev) =>
                        prev.map((p, i) => (i === index ? { ...p, role: e.target.value } : p)),
                      )
                    }
                    placeholder="岗位"
                    className={INPUT_CLASS}
                    aria-label="岗位"
                  />
                  <button
                    type="button"
                    onClick={() => setStaff((prev) => prev.filter((_, i) => i !== index))}
                    className={cn(
                      'shrink-0 rounded border border-season-border px-2 text-sm text-gray-600 transition hover:border-holiday-legal hover:text-holiday-legal',
                      FOCUS_RING,
                    )}
                    aria-label={`删除 ${person.name}`}
                  >
                    删
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-gray-600">每周休</span>
                  {WEEKDAYS.map((label, day) => (
                    <label key={label} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={person.weeklyRestDays.includes(day)}
                        onChange={(e) =>
                          setStaff((prev) =>
                            prev.map((p, i) =>
                              i === index
                                ? {
                                    ...p,
                                    weeklyRestDays: e.target.checked
                                      ? [...p.weeklyRestDays, day]
                                      : p.weeklyRestDays.filter((d) => d !== day),
                                  }
                                : p,
                            ),
                          )
                        }
                      />
                      {label}
                    </label>
                  ))}
                  <label className="ml-auto flex items-center gap-1">
                    <span className="text-gray-600">最多连上</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={person.maxConsecutiveDays}
                      onChange={(e) =>
                        setStaff((prev) =>
                          prev.map((p, i) =>
                            i === index
                              ? { ...p, maxConsecutiveDays: Number(e.target.value) }
                              : p,
                          ),
                        )
                      }
                      className="w-16 rounded border border-season-border bg-season-surface px-2 py-1 text-sm"
                      aria-label="最大连续上班天数"
                    />
                    <span className="text-gray-600">天</span>
                  </label>
                </div>

                <label className="mt-2 block text-xs text-gray-600">
                  不能上班的日期（逗号分隔，如 2026-10-01,2026-10-02）
                  <input
                    value={(person.unavailableDates ?? []).join(',')}
                    onChange={(e) =>
                      setStaff((prev) =>
                        prev.map((p, i) =>
                          i === index
                            ? {
                                ...p,
                                unavailableDates: e.target.value
                                  .split(/[,，\s]+/)
                                  .map((v) => v.trim())
                                  .filter(Boolean),
                              }
                            : p,
                        ),
                      )
                    }
                    className={cn(INPUT_CLASS, 'mt-1')}
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <SpreadsheetImporter
            hint="支持 .xlsx 与 .csv；中文 Excel 另存的 GBK 编码 CSV 也能正确读出。导入会替换当前名单。"
            sample="姓名 | 岗位 | 每周休息 | 最多连上 | 不可上班日期"
            fields={[
              {
                key: 'name',
                label: '姓名',
                keywords: ['姓名', '名字', '员工', '人员', 'name'],
                required: true,
              },
              { key: 'role', label: '岗位', keywords: ['岗位', '角色', '职位', 'role'] },
              {
                key: 'restDays',
                label: '每周休息（星期）',
                keywords: ['周休', '休息', 'rest'],
              },
              {
                key: 'maxConsecutive',
                label: '最多连上天数',
                keywords: ['连上', '连续', 'consecutive'],
              },
              {
                key: 'unavailableDates',
                label: '不可上班日期',
                keywords: ['不可', '请假', '休假', 'unavailable'],
              },
            ]}
            onConfirm={(sheet, mapping) => {
              const imported = sheetToStaff(
                sheet,
                mapping as Record<StaffColumn, number>,
              );
              if (imported.length === 0) {
                setError('没有读到有效的人员行（至少要有姓名）');
                return;
              }
              setStaff(imported);
              setResult(null);
              setError(null);
            }}
          />
        </section>

        <section className="rounded-lg border border-season-border bg-season-surface p-4">
          <h2 className="mb-2 text-base font-bold">班次</h2>
          <ul className="space-y-2">
            {shifts.map((shift, index) => (
              <li key={shift.id} className="flex gap-2">
                <input
                  value={shift.name}
                  onChange={(e) =>
                    setShifts((prev) =>
                      prev.map((s, i) => (i === index ? { ...s, name: e.target.value } : s)),
                    )
                  }
                  className={INPUT_CLASS}
                  aria-label="班次名称"
                />
                <input
                  type="time"
                  value={shift.start}
                  onChange={(e) =>
                    setShifts((prev) =>
                      prev.map((s, i) => (i === index ? { ...s, start: e.target.value } : s)),
                    )
                  }
                  className={INPUT_CLASS}
                  aria-label="开始时间"
                />
                <input
                  type="time"
                  value={shift.end}
                  onChange={(e) =>
                    setShifts((prev) =>
                      prev.map((s, i) => (i === index ? { ...s, end: e.target.value } : s)),
                    )
                  }
                  className={INPUT_CLASS}
                  aria-label="结束时间"
                />
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* 结果 */}
      <div>
        {error && (
          <p role="alert" className="mb-3 rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
            {error}
          </p>
        )}

        {result ? (
          <div className="space-y-4">
            {result.warnings.map((warning) => (
              <p
                key={warning}
                className="rounded border border-season-border bg-season-surface p-3 text-sm text-gray-700"
              >
                {warning}
              </p>
            ))}

            <div className="overflow-x-auto rounded-lg border border-season-border bg-season-surface">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-season-border">
                    <th scope="col" className="sticky left-0 bg-season-surface px-2 py-2 font-medium">
                      姓名
                    </th>
                    {days.map((day) => (
                      <th key={day} scope="col" className="px-1 py-2 text-center font-medium">
                        {Number(day.slice(8, 10))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.summary.map((row) => (
                    <tr key={row.staffId} className="border-b border-season-border last:border-b-0">
                      <th scope="row" className="sticky left-0 bg-season-surface px-2 py-1 font-medium">
                        {row.name}
                        <span className="ml-1 text-gray-600">{row.workDays}天</span>
                      </th>
                      {days.map((day) => {
                        const list = byDate.get(day) ?? [];
                        const mine = list.filter((a) => a.staffId === row.staffId);
                        const isHoliday = holidays.includes(day);
                        return (
                          <td
                            key={day}
                            className={cn(
                              'px-1 py-1 text-center',
                              isHoliday && 'bg-season-bg text-gray-600',
                            )}
                          >
                            {mine.map((a) => (
                              <span
                                key={`${a.shiftId}-${a.staffId}`}
                                className="mr-0.5 inline-block rounded bg-holiday-legal/10 px-1 text-holiday-legal"
                              >
                                {shiftById.get(a.shiftId)?.name.slice(0, 1) ?? '班'}
                              </span>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-lg border border-season-border bg-season-surface p-4">
              <h2 className="mb-2 text-base font-bold">每个人的班量</h2>
              <ul className="space-y-1 text-sm">
                {result.summary.map((row) => (
                  <li key={row.staffId} className="flex flex-wrap gap-x-3 text-gray-700">
                    <span className="font-medium">{row.name}</span>
                    <span>上班 {row.workDays} 天</span>
                    <span>休息 {row.restDays} 天</span>
                    <span>周末上班 {row.weekendWorkDays} 天</span>
                    {Object.entries(row.byShift).map(([shiftId, count]) => (
                      <span key={shiftId}>
                        {shiftById.get(shiftId)?.name ?? shiftId} {count} 次
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>

            {result.shortages.length > 0 && (
              <div className="rounded-lg border border-holiday-legal/40 bg-season-surface p-4">
                <h2 className="mb-2 text-base font-bold">人手缺口</h2>
                <ul className="space-y-1 text-sm text-gray-700">
                  {result.shortages.map((gap) => (
                    <li key={`${gap.date}-${gap.shiftId}`}>
                      {gap.date} · {shiftById.get(gap.shiftId)?.name ?? gap.shiftId} 缺 {gap.missing} 人
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.violations.length > 0 && (
              <div className="rounded-lg border border-holiday-legal/40 bg-season-surface p-4">
                <h2 className="mb-2 text-base font-bold">约束冲突</h2>
                <ul className="space-y-1 text-sm text-gray-700">
                  {result.violations.map((v, i) => (
                    <li key={`${v.staffId}-${v.date}-${i}`}>
                      {result.summary.find((s) => s.staffId === v.staffId)?.name ?? v.staffId} ·{' '}
                      {v.date}：{v.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-season-border bg-season-surface p-5 text-sm leading-relaxed text-gray-700">
            <h2 className="mb-2 text-base font-bold text-gray-900">怎么用</h2>
            <p>
              左边改名单与条件，点「生成排班」：算法会按「已排天数少的人优先」公平分配，
              并自动避开不能上班的日期、固定周休日与法定假日。
            </p>
            <p className="mt-2">
              排不满时不会偷偷少排人，而是把缺口列出来——是加班、还是加人手，由你决定。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
