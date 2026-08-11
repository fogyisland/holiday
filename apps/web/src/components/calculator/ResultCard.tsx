import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { PaySummary } from '@holiday/shared';

const CNY = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });

/**
 * 薪酬汇总卡片：6 个数字（总天数 / 法定 / 休息 / 工作 / 日基 / 总工资）。
 * 类型徽章用 holiday palette token（legal/rest/work），不写死红/橙/绿。
 */
export function ResultCard({ summary }: { summary: PaySummary }) {
  const { totalDays, legalDays, restDays, workDays, dailyBase, totalPay } = summary;
  return (
    <Card>
      <h3 className="mb-4 text-lg font-semibold">计算结果</h3>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="总天数" value={`${totalDays} 天`} />
        <Stat
          label="法定假"
          value={`${legalDays} 天`}
          badge={<Badge variant="legal">法定</Badge>}
        />
        <Stat
          label="休息日"
          value={`${restDays} 天`}
          badge={<Badge variant="rest">休息</Badge>}
        />
        <Stat
          label="工作日"
          value={`${workDays} 天`}
          badge={<Badge variant="work">工作</Badge>}
        />
        <Stat label="日基工资" value={CNY.format(dailyBase)} />
        <Stat label="总工资" value={CNY.format(totalPay)} strong />
      </div>
    </Card>
  );
}

function Stat({
  label,
  value,
  badge,
  strong,
}: {
  label: string;
  value: string;
  badge?: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={strong ? 'mt-1 text-xl font-semibold' : 'mt-1 text-lg'}>{value}</p>
      {badge && <div className="mt-1">{badge}</div>}
    </div>
  );
}
