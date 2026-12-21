'use client';

import { cn } from '@/lib/utils';
import type { PensionResult } from '@holiday/shared';

/**
 * 退休金计算结果卡片。
 *
 * 结果要**可核对**：除了总额，还给出三部分构成、替代率、法定退休年龄、
 * 计发月数与最低缴费年限达标情况，并把用到的公式原样列出来。
 * 一个只给「2317 元/月」的数字，对想确认自己算得对不对的人没有用。
 */
export function PensionResultCard({ result }: { result: PensionResult }) {
  const statutory = result.statutory;

  return (
    <div className="rounded-lg border border-season-border bg-season-surface p-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-season-border pb-4">
        <div>
          <p className="text-sm text-gray-600">预计月养老金</p>
          <p className="font-mono text-3xl font-bold text-holiday-legal">
            ¥{result.totalMonthly.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}
          </p>
          <p className="mt-1 text-sm text-gray-700">
            年度合计 ¥
            {result.totalAnnual.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
            　替代率 {(result.replacementRate * 100).toFixed(1)}%
          </p>
        </div>
        <p
          className={cn(
            'rounded px-3 py-1 text-xs font-semibold',
            result.meetsMinimum
              ? 'bg-holiday-yi/10 text-holiday-yi'
              : 'bg-holiday-legal/10 text-holiday-legal',
          )}
        >
          {result.meetsMinimum
            ? `缴费年限已达最低要求（${result.minContributionYears} 年）`
            : `缴费年限未达最低要求（需 ${result.minContributionYears} 年）`}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <Item
          label="法定退休年龄"
          value={`${statutory.retirementAge.toFixed(2).replace(/\.?0+$/, '')} 周岁`}
          note={
            statutory.delayMonths > 0
              ? `较原法定年龄延迟 ${statutory.delayMonths} 个月`
              : '未受延迟退休影响'
          }
        />
        <Item label="退休年月" value={`${result.retirementYear} 年 ${result.retirementMonth} 月`} />
        <Item label="缴费年限" value={`${result.contributionYears} 年`} />
        <Item label="计发月数" value={`${result.retirementMonths} 个月`} />
        <Item
          label="基础养老金"
          value={`¥${result.basePension.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}/月`}
        />
        <Item
          label="个人账户养老金"
          value={`¥${result.accountPension.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}/月`}
        />
        {result.transitionalPension > 0 && (
          <Item
            label="过渡性养老金"
            value={`¥${result.transitionalPension.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}/月`}
          />
        )}
        <Item
          label="退休时个人账户"
          value={`¥${result.accountBalance.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`}
        />
      </dl>

      <div className="mt-4 border-t border-season-border pt-3">
        <p className="mb-2 text-sm font-semibold">计算依据</p>
        <ul className="space-y-1 text-xs leading-relaxed text-gray-700">
          {result.rules.map((rule) => (
            <li key={rule}>· {rule}</li>
          ))}
          <li>· {statutory.policyLabel}</li>
        </ul>
      </div>

      <p className="mt-4 text-xs text-gray-600">
        结果按你填写的参数估算，未计入各地过渡政策与年度调整，实际以社保经办机构核算为准。
      </p>
    </div>
  );
}

function Item({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-gray-600">{label}</dt>
      <dd className="font-medium text-gray-900">{value}</dd>
      {note && <dd className="text-xs text-gray-600">{note}</dd>}
    </div>
  );
}
