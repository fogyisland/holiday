import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

/**
 * 星座单页的加载态。
 *
 * 只放在 `[sign]` 段下：`/horoscope`（星座选择页）是**静态**页，
 * 放在 `/horoscope/` 目录下会连它一起变成「只输出骨架」。
 */
export default function Loading() {
  return <LoadingSkeleton />;
}
