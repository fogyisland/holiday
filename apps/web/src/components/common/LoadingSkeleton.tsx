/**
 * 路由级加载骨架。
 *
 * 抽成组件是因为它要放在**多个**路由段下（见各目录的 `loading.tsx`），
 * 而 `loading.tsx` 必须是各自目录里的一个文件，不能直接共享。
 */
export function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10" aria-busy="true" aria-live="polite">
      <span className="sr-only">正在加载…</span>
      <div className="h-8 w-56 rounded bg-gray-100" />
      <div className="mt-4 h-4 w-full max-w-xl rounded bg-gray-100" />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="h-40 rounded-lg border border-season-border bg-season-surface" />
        <div className="h-40 rounded-lg border border-season-border bg-season-surface" />
      </div>
    </div>
  );
}
