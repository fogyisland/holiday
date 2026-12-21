/**
 * 后台各标签页共用的取数与展示辅助。
 */
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 调用后台接口并解包。
 *
 * 全站响应信封是 `{ data, meta }`，这里直接把 `data` 交给调用方 ——
 * 否则每个调用点都要再写一次 `body.data`，漏一处就是 undefined 崩溃。
 *
 * 失败一律抛 `Error`（带后端给的中文原因），由各标签页自己 catch 并显示。
 * 过去所有后台数据都由 AdminConsole 一次 `Promise.all` 拉，任何一个失败
 * 整个后台就变成「暂无数据」——用户分不清是「真的没有」还是「服务挂了」。
 */
export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: 'no-store', ...init });
  const body = (await res.json().catch(() => null)) as
    | { data?: unknown; error?: { message?: string } }
    | null;
  if (!res.ok) {
    throw new Error(body?.error?.message ?? `请求失败（HTTP ${res.status}）`);
  }
  return (body?.data ?? body) as T;
}

/** 标签页统一的错误提示条。 */
export function AdminError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded border border-holiday-legal/40 bg-holiday-legal/5 p-3 text-sm text-holiday-legal">
      {message}
    </p>
  );
}

/** 标签页统一的加载态。 */
export function AdminLoading({ text = '正在加载…' }: { text?: string }) {
  return <p className="text-sm text-gray-600">{text}</p>;
}

/** 分页控件。 */
export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) {
    return <p className="text-xs text-gray-600">共 {total} 条</p>;
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-700">
      <span>
        共 {total} 条 · 第 {page + 1}/{pages} 页
      </span>
      <button
        type="button"
        disabled={page <= 0}
        onClick={() => onChange(page - 1)}
        className={cn(
          'rounded border border-season-border bg-season-surface px-2.5 py-1 disabled:opacity-40',
          FOCUS_RING,
        )}
      >
        上一页
      </button>
      <button
        type="button"
        disabled={page >= pages - 1}
        onClick={() => onChange(page + 1)}
        className={cn(
          'rounded border border-season-border bg-season-surface px-2.5 py-1 disabled:opacity-40',
          FOCUS_RING,
        )}
      >
        下一页
      </button>
    </div>
  );
}

/** 表格的通用外壳（横向可滚动 + 统一样式）。 */
export function AdminTable({ minWidth, children }: { minWidth: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm" style={{ minWidth }}>{children}</table>
    </div>
  );
}

/** 表头单元格。 */
export function Th({ children }: { children: React.ReactNode }) {
  return (
    <th scope="col" className="py-2 pr-3 font-medium text-xs text-gray-600">
      {children}
    </th>
  );
}
