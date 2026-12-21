'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PensionResultCard } from './PensionResultCard';
import { SaveRecordButton } from '@/components/auth/SaveRecordButton';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { PensionBase, PensionResult, StatutoryRetirement } from '@holiday/shared';

/**
 * 退休金计算表单。
 *
 * 两个数据来源：
 * - **法定退休年龄**：随出生年月与性别自动向 `/api/v1/pension/statutory` 取，
 *   并预填退休年月——用户可以再改（弹性提前/延迟退休最多各 3 年）。
 * - **测算结果**：点计算后 POST `/api/v1/pension/calculate`。
 *
 * 计算逻辑放在服务端，前端只做输入与展示——避免两处实现算出两个结果。
 */

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

const GENDERS: ReadonlyArray<{ value: 'male' | 'female50' | 'female55'; label: string }> = [
  { value: 'male', label: '男职工' },
  { value: 'female55', label: '女职工（原 55 周岁退休）' },
  { value: 'female50', label: '女职工（原 50 周岁退休）' },
];

interface FormState {
  gender: 'male' | 'female50' | 'female55';
  birthYear: number;
  birthMonth: number;
  startYear: number;
  startMonth: number;
  retirementYear: number;
  retirementMonth: number;
  contributionBase: number;
  wageBase: number;
  contributionIndex: number;
  accountRate: number;
  deemedYears: number;
  transitionCoeff: number;
  regionCode: string;
}

const INITIAL: FormState = {
  gender: 'male',
  birthYear: 1980,
  birthMonth: 1,
  startYear: 2000,
  startMonth: 1,
  retirementYear: 0,
  retirementMonth: 0,
  contributionBase: 8000,
  wageBase: 8000,
  contributionIndex: 1,
  accountRate: 3,
  deemedYears: 0,
  transitionCoeff: 0.01,
  regionCode: '',
};

export function PensionForm() {
  const [form, setForm] = useState<FormState>(INITIAL);
  const [regions, setRegions] = useState<PensionBase[]>([]);
  const [statutory, setStatutory] = useState<StatutoryRetirement | null>(null);
  const [result, setResult] = useState<PensionResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** 测算结果的错误提示。 */
  const [error, setError] = useState<string | null>(null);
  /**
   * 取法定退休年龄失败的提示。
   *
   * 早先它和测算错误共用一个 `error`，于是「无法获取法定退休年龄」
   * 会出现在测算结果的位置上——两件事互不相干，混在一起只会让人以为测算失败。
   */
  const [statutoryError, setStatutoryError] = useState<string | null>(null);
  /**
   * 用户有没有手动改过退休年月。
   *
   * 改过之后，后台推算出来的法定退休年月就**不再回填**：
   * 否则用户刚填的日期会被无声改回法定值，而且界面上一点提示都没有。
   */
  const retirementTouchedRef = useRef(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]): void =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // 加载全国 31 个省/市的养老金计发基数与过渡系数。
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/pension/regions')
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { regions?: PensionBase[] } } | null) => {
        if (!cancelled && body?.data?.regions) {
          setRegions(body.data.regions);
        }
      })
      .catch(() => {
        // 离线或测试环境忽略
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedRegion = regions.find((r) => r.regionCode === form.regionCode) ?? null;

  function onSelectRegion(regionCode: string): void {
    const region = regions.find((r) => r.regionCode === regionCode);
    setForm((prev) => ({
      ...prev,
      regionCode,
      wageBase: region ? region.wageBase : prev.wageBase,
      transitionCoeff: region ? region.transitionCoeff : prev.transitionCoeff,
    }));
  }

  // 出生年月或性别变化时，向服务端要法定退休年龄，并预填退休年月。
  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({
      birthYear: String(form.birthYear),
      birthMonth: String(form.birthMonth),
      gender: form.gender,
    });
    fetch(`/api/v1/pension/statutory?${query.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`请求失败（${res.status}）`);
        return (await res.json()) as { data: StatutoryRetirement };
      })
      .then((body) => {
        if (cancelled) return;
        setStatutory(body.data);
        setStatutoryError(null);
        // 用户手动改过退休年月就别再覆盖——否则用户刚填的日期会被无声改回法定推算值。
        if (!retirementTouchedRef.current) {
          setForm((prev) => ({
            ...prev,
            retirementYear: body.data.retirementYear,
            retirementMonth: body.data.retirementMonth,
          }));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setStatutoryError(err instanceof Error ? err.message : '无法获取法定退休年龄');
      });
    return () => {
      cancelled = true;
    };
  }, [form.birthYear, form.birthMonth, form.gender]);

  const onSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetch('/api/v1/pension/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gender: form.gender,
            birthYear: form.birthYear,
            birthMonth: form.birthMonth,
            startYear: form.startYear,
            startMonth: form.startMonth,
            retirementYear: form.retirementYear || undefined,
            retirementMonth: form.retirementMonth || undefined,
            contributionBase: form.contributionBase,
            wageBase: form.wageBase,
            contributionIndex: form.contributionIndex,
            accountRate: form.accountRate,
            deemedYears: form.deemedYears > 0 ? form.deemedYears : undefined,
            transitionCoeff: form.transitionCoeff,
          }),
        });
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
          data?: PensionResult;
        } | null;
        if (!res.ok || !body?.data) {
          throw new Error(body?.error?.message ?? `计算失败（${res.status}）`);
        }
        setResult(body.data);
      } catch (err) {
        setResult(null);
        setError(err instanceof Error ? err.message : '计算失败，请稍后重试');
      } finally {
        setSubmitting(false);
      }
    },
    [form],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={onSubmit} className="space-y-4">
        <fieldset className="rounded-lg border border-season-border bg-season-surface p-5">
          <legend className="px-1 text-sm font-semibold">基本情况</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">身份</span>
              <select
                value={form.gender}
                onChange={(e) => set('gender', e.target.value as FormState['gender'])}
                className={INPUT_CLASS}
              >
                {GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">出生年月</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1940}
                  max={2010}
                  value={form.birthYear}
                  onChange={(e) => set('birthYear', Number(e.target.value))}
                  className={INPUT_CLASS}
                  aria-label="出生年"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.birthMonth}
                  onChange={(e) => set('birthMonth', Number(e.target.value))}
                  className={INPUT_CLASS}
                  aria-label="出生月"
                />
              </div>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">参加工作年月</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1950}
                  max={2100}
                  value={form.startYear}
                  onChange={(e) => set('startYear', Number(e.target.value))}
                  className={INPUT_CLASS}
                  aria-label="参加工作年"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.startMonth}
                  onChange={(e) => set('startMonth', Number(e.target.value))}
                  className={INPUT_CLASS}
                  aria-label="参加工作月"
                />
              </div>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">退休年月</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1990}
                  max={2100}
                  value={form.retirementYear}
                  onChange={(e) => {
                    // 记下用户改过：之后后台取回的法定年月不再回填到这里。
                    retirementTouchedRef.current = true;
                    set('retirementYear', Number(e.target.value));
                  }}
                  className={INPUT_CLASS}
                  aria-label="退休年"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.retirementMonth}
                  onChange={(e) => {
                    retirementTouchedRef.current = true;
                    set('retirementMonth', Number(e.target.value));
                  }}
                  className={INPUT_CLASS}
                  aria-label="退休月"
                />
              </div>
            </label>
          </div>
          {statutory && (
            <p className="mt-3 rounded border border-season-border bg-season-bg px-3 py-2 text-xs text-gray-700">
              按现行延迟退休政策，法定退休年龄为{' '}
              <strong className="text-gray-900">
                {statutory.retirementAge.toFixed(2).replace(/\.?0+$/, '')} 周岁
              </strong>
              （{statutory.retirementYear} 年 {statutory.retirementMonth} 月退休
              {statutory.delayMonths > 0
                ? `，较原年龄延迟 ${statutory.delayMonths} 个月`
                : ''}
              ）。{statutory.policyLabel}
              {retirementTouchedRef.current && '（你已手动改过退休年月，以上法定年月仅作参考）'}
            </p>
          )}
          {statutoryError && (
            <p
              role="alert"
              className="mt-3 rounded border border-holiday-legal/40 px-3 py-2 text-xs text-holiday-legal"
            >
              取法定退休年龄失败：{statutoryError}。测算仍可继续，退休年月请手工填写。
            </p>
          )}
        </fieldset>

        <fieldset className="rounded-lg border border-season-border bg-season-surface p-5">
          <legend className="px-1 text-sm font-semibold">缴费与计发参数</legend>
          <div className="mb-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">退休省/市（自动带入最新计发基数与过渡系数）</span>
              <select
                value={form.regionCode}
                onChange={(e) => onSelectRegion(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">手动填写（不套用地区参考值）</option>
                {regions.map((region) => (
                  <option key={region.regionCode} value={region.regionCode}>
                    {region.regionName}（{region.year} 年参考：{region.wageBase} 元/月）
                  </option>
                ))}
              </select>
            </label>
            {selectedRegion && (
              <p className="mt-1.5 text-xs text-gray-600">
                已应用 <strong>{selectedRegion.regionName}</strong> {selectedRegion.year} 年计发基数{' '}
                <strong>{selectedRegion.wageBase} 元/月</strong>，过渡系数{' '}
                <strong>{(selectedRegion.transitionCoeff * 100).toFixed(1)}%</strong>
                {selectedRegion.note ? `（${selectedRegion.note}）` : ''}
                。仍可手动微调下方数值。
              </p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">月缴费基数（元）</span>
              <input
                type="number"
                min={100}
                max={100000}
                value={form.contributionBase}
                onChange={(e) => set('contributionBase', Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">退休时计发基数（元/月）</span>
              <input
                type="number"
                min={100}
                max={100000}
                value={form.wageBase}
                onChange={(e) => set('wageBase', Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">平均缴费工资指数</span>
              <input
                type="number"
                step={0.05}
                min={0.6}
                max={3}
                value={form.contributionIndex}
                onChange={(e) => set('contributionIndex', Number(e.target.value))}
                className={INPUT_CLASS}
              />
              <span className="mt-1 block text-xs text-gray-600">
                1 表示历年缴费工资与社平相当；0.6 是下限，3 是上限
              </span>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">个人账户记账利率（%）</span>
              <input
                type="number"
                step={0.1}
                min={0}
                max={10}
                value={form.accountRate}
                onChange={(e) => set('accountRate', Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">视同缴费年限（年）</span>
              <input
                type="number"
                step={0.5}
                min={0}
                max={40}
                value={form.deemedYears}
                onChange={(e) => set('deemedYears', Number(e.target.value))}
                className={INPUT_CLASS}
              />
              <span className="mt-1 block text-xs text-gray-600">
                1996 年前的工作年限，填了会叠加过渡性养老金
              </span>
            </label>
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className={cn(
            'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60',
            FOCUS_RING,
          )}
        >
          {submitting ? '计算中…' : '测算退休金'}
        </button>
      </form>

      <div>
        {result ? (
          <div className="space-y-3">
            <div className="flex justify-end">
              <SaveRecordButton
                kind="pension"
                title={`退休金测算（${selectedRegion?.regionName ?? '自定义'}，月领 ${result.totalMonthly.toFixed(2)} 元）`}
                input={form}
                result={result}
              />
            </div>
            <PensionResultCard result={result} />
          </div>
        ) : (
          <div className="rounded-lg border border-season-border bg-season-surface p-5 text-sm leading-relaxed text-gray-700">
            <h2 className="mb-2 text-base font-bold text-gray-900">怎么算的</h2>
            <p>
              按《国务院关于完善企业职工基本养老保险制度的决定》（国发〔2005〕38 号）：
            </p>
            <ul className="mt-2 space-y-1.5 text-xs">
              <li>
                <strong>基础养老金</strong> = 退休时计发基数 × (1 + 平均缴费工资指数) ÷ 2 ×
                缴费年限 × 1%
              </li>
              <li>
                <strong>个人账户养老金</strong> = 个人账户储存额 ÷ 计发月数
              </li>
              <li>
                <strong>过渡性养老金</strong>（「中人」）= (领取时计发基数 + 本人指数化平均缴费工资)
                ÷ 2 × 视同缴费年限 × 1%
              </li>
            </ul>
            <p className="mt-3">
              填好左边的参数点「测算退休金」，这里会给出月额、年度额、替代率，
              以及每一项的计算依据。退休年龄按 2025 年起的渐进式延迟退休政策自动推算。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
