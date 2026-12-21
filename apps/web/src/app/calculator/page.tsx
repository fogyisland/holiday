import type { Metadata } from 'next';
import Link from 'next/link';
import { PayForm } from '@/components/calculator/PayForm';
import { LoginPromptBanner } from '@/components/auth/LoginPromptBanner';
import { todayInShanghai, addDays } from '@/lib/date';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

export const metadata: Metadata = {
  title: '薪酬计算器',
  description:
    '按《劳动法》第 44 条估算法定节假日、休息日与工作日的薪酬倍数与总额。结果仅供参考。',
};

/**
 * 默认日期取「今天」，必须动态渲染：静态预渲染会把构建当天的日期固化进 HTML，
 * 之后访问看到的默认区间会过期。
 */
export const dynamic = 'force-dynamic';

/**
 * 薪酬计算器外壳（服务端组件）。
 * 默认日期来自 `todayInShanghai()`（避免 hydration 时区差异），
 * 结束日期 = 今天 + 30 天。客户端表单接收 `initial` 作为初始 prop。
 */
export default function CalculatorPage() {
  const startDate = todayInShanghai();
  const endDate = addDays(startDate, 30);

  return (
    <div className="mx-auto max-w-3xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">薪酬计算器</h1>
      <p className="mb-6 text-sm text-gray-600">
        按法定规则估算加班、休息日与节假日的工资报酬。结果仅供参考，详见{' '}
        <Link href="/about" className={cn('rounded underline hover:text-holiday-legal', FOCUS_RING)}>
          免责声明
        </Link>
        。
      </p>
      <LoginPromptBanner feature="保存薪酬测算记录" />
      <PayForm initial={{ startDate, endDate }} />
    </div>
  );
}
