import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { DayPay, DayType } from '@holiday/shared';

const CNY = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });

const TYPE_LABELS: Record<DayType, string> = {
  legal: '法定',
  rest: '休息',
  work: '工作',
};

/**
 * 明细表：用语义化 <table><thead><tbody>，不用 grid/flex 假装表格。
 * 类型列：中文「法定/休息/工作」+ 倍数（×3/×2/×1）并列，徽章走 holiday palette token。
 */
export function ResultTable({ breakdown }: { breakdown: DayPay[] }) {
  return (
    <Card>
      <h3 className="mb-4 text-lg font-semibold">每日明细</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th scope="col" className="py-2 pr-4">日期</th>
              <th scope="col" className="py-2 pr-4">名称</th>
              <th scope="col" className="py-2 pr-4">类型</th>
              <th scope="col" className="py-2 pr-4">倍数</th>
              <th scope="col" className="py-2 pr-4">日基</th>
              <th scope="col" className="py-2 pr-4">当日工资</th>
            </tr>
          </thead>
          <tbody>
            {breakdown.map((row) => (
              <tr key={row.date} className="border-b border-gray-100">
                <td className="py-2 pr-4 font-mono">{row.date}</td>
                <td className="py-2 pr-4">{row.name ?? '—'}</td>
                <td className="py-2 pr-4">
                  <Badge variant={row.type}>{TYPE_LABELS[row.type]}</Badge>
                </td>
                <td className="py-2 pr-4">×{row.multiplier}</td>
                <td className="py-2 pr-4">{CNY.format(row.dailyBase)}</td>
                <td className="py-2 pr-4">{CNY.format(row.pay)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
