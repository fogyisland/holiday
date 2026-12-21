import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

/**
 * 年度节假日页的加载态。
 *
 * 只放在 `[year]` 段下：`/holidays`（年份索引）是**静态**页，
 * 放在 `/holidays/` 目录下会连它一起变成「只输出骨架」。
 */
export default function Loading() {
  return <LoadingSkeleton />;
}
