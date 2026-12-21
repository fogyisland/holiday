import { redirect } from 'next/navigation';
import { todayInShanghai } from '@/lib/date';

/**
 * 万年历入口。
 *
 * 302 到当前月份。必须强制动态渲染——若是静态缓存，构建后每一天都会落在
 * 错误的月份上（与 `/almanac` 同样的道理）。
 */
export const dynamic = 'force-dynamic';

export default function CalendarIndexPage() {
  const today = todayInShanghai();
  redirect(`/calendar/${today.slice(0, 4)}/${today.slice(5, 7)}`);
}
