import { cn } from '@/lib/utils';

/**
 * 卡片。表面色走节气主题（`season.surface` / `season.border`），随当日节气整体换底。
 * 这里只动 surface 层，`holiday.*` 语义色不在本组件出现。
 */
export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-season-border bg-season-surface p-6 shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}
