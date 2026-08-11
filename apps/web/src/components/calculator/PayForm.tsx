'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { fetchPay } from '@/lib/api';
import type { PayInput, PayResult, SalaryPeriod } from '@holiday/shared';
import { ResultCard } from './ResultCard';
import { ResultTable } from './ResultTable';
import { RulesList } from './RulesList';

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

/**
 * baseSalary 上限。一千万月薪已经覆盖绝大多数场景；超过这个值通常是误输入（科学计数法粘贴、单位错误等）。
 * 服务端没有硬上限，所以这里设客户端闸门——避免一个明显错误的请求消耗 API 资源。
 */
const MAX_BASE_SALARY = 10_000_000;

/**
 * 薪酬计算表单（客户端组件）。
 *
 * 客户端校验优先：baseSalary 必须 > 0，startDate <= endDate。校验失败
 * 不调用 API，且不显示旧 result（按 brief §3 "显示错误时不显示旧结果"）。
 *
 * 不发生路由跳转：按钮 type="button"，不嵌 <form>，避免 submit 默认行为。
 */
export function PayForm({ initial }: PayFormProps) {
  const [period, setPeriod] = useState<Period>(initial.period ?? 'monthly');
  const [baseSalary, setBaseSalary] = useState<number>(initial.baseSalary ?? 10000);
  const [startDate, setStartDate] = useState<string>(initial.startDate);
  const [endDate, setEndDate] = useState<string>(initial.endDate);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PayResult | null>(null);

  const prefix = PERIODS.find((p) => p.value === period)?.prefix ?? '¥';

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
    setBaseSalary(10000);
    setStartDate(initial.startDate);
    setEndDate(initial.endDate);
    setError(null);
    setResult(null);
  }

  function onSalaryChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const raw = e.target.value;
    if (raw === '') {
      setBaseSalary(0);
      return;
    }
    const n = Number(raw);
    setBaseSalary(Number.isFinite(n) ? Math.max(0, n) : 0);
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
              value={Number.isFinite(baseSalary) ? baseSalary : ''}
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

          <div className="flex items-center gap-4">
            {/*
              aria-busy 让读屏在请求进行中播报"忙"，配合 disabled 一起用：
              disabled 只说明"不能点"，不说明"正在处理"（关闭 Task 24 的 Minor 项）。
            */}
            <Button type="button" onClick={onSubmit} disabled={submitting} aria-busy={submitting}>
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

      {result && (
        <>
          <div className="mt-4">
            <ResultCard summary={result.summary} />
          </div>
          <div className="mt-4">
            <ResultTable breakdown={result.breakdown} />
          </div>
          <div className="mt-4">
            <RulesList rules={result.rulesApplied} />
          </div>
        </>
      )}
    </>
  );
}
