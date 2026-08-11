import Link from 'next/link';
import { PayForm } from '@/components/calculator/PayForm';
import { todayInShanghai, addDays } from '@/lib/date';

/**
 * 薪酬计算器外壳（服务端组件）。
 * 默认日期来自 `todayInShanghai()`（避免 hydration 时区差异），
 * 结束日期 = 今天 + 30 天。客户端表单接收 `initial` 作为初始 prop。
 */
export default function CalculatorPage() {
  const startDate = todayInShanghai();
  const endDate = addDays(startDate, 30);

  return (
    <div className="mx-auto max-w-3xl p-4">
      <h1 className="mb-2 text-3xl font-bold">薪酬计算器</h1>
      <p className="mb-6 text-sm text-gray-500">
        按法定规则估算加班、休息日与节假日的工资报酬。结果仅供参考，详见{' '}
        <Link href="/about" className="underline hover:text-holiday-legal">
          免责声明
        </Link>
        。
      </p>
      <PayForm initial={{ startDate, endDate }} />
    </div>
  );
}
