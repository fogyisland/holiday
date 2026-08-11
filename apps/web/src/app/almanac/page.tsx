import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { todayInShanghai } from '@/lib/date';

export const metadata: Metadata = {
  title: '今日黄历',
  description: '今日黄历宜忌、冲煞、五行与吉神方位，内容仅供文化参考。',
};

/**
 * 重定向到今日黄历。必须强制动态渲染——若是静态缓存，构建后每一天都会落在
 * 错误的日期上。`dynamic = 'force-dynamic'` 让 Next.js 每次请求都重新计算 "今天"。
 */
export const dynamic = 'force-dynamic';

export default function AlmanacIndexPage() {
  const today = todayInShanghai();
  redirect(`/almanac/${today}`);
}
