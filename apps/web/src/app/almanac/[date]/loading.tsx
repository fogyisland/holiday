import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

/**
 * 老黄历单日页的加载态。
 *
 * 只放在 `[date]` 段下：`/almanac`（重定向到今天）是**静态**页，
 * 放在 `/almanac/` 目录下会连它一起变成「只输出骨架」，
 * 静态页的正文必须留在 HTML 里给搜索引擎。
 */
export default function Loading() {
  return <LoadingSkeleton />;
}
