import { Card } from '@/components/ui/Card';

/**
 * 适用规则列表。为空时整块隐藏，避免空卡片噪音。
 */
export function RulesList({ rules }: { rules: string[] }) {
  if (rules.length === 0) return null;
  return (
    <Card>
      <h3 className="mb-3 text-lg font-semibold">适用规则</h3>
      <ul className="list-inside list-disc space-y-1 text-sm text-gray-700">
        {rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </Card>
  );
}
