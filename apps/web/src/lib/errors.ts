/**
 * 站点统一的错误类型与摘要常量。
 *
 * 单独成文件（而不是放在 `lib/api.ts` 里）有两个原因：
 *
 * 1. `app/error.tsx` 是**客户端**组件。它要判断「是不是上游挂了」，
 *    就得 import 一个常量；若这个常量住在 `lib/api.ts` 里，
 *    连带会把整个取数模块（以及 `lib/apiBase.ts` 的 `process.env` 读取）
 *    打进客户端包。错误边界的客户端包应当越小越好。
 * 2. `lib/api.ts` 只在服务端用得上，把它整个 import 进客户端边界
 *    没有意义。
 */

/**
 * 上游不可达时写入错误的 digest。
 *
 * 生产环境里 Next **不会**把服务端错误的 message 传到客户端的
 * `error.tsx`（那是防内部细节泄露），但 `digest` 会传。
 * 所以客户端要区分「服务暂时不可用」和「程序出错了」，
 * 只能靠它。
 */
export const UPSTREAM_ERROR_DIGEST = 'UPSTREAM_API_UNAVAILABLE';

/**
 * 上游 API 出问题了——网络连不上，或上游返回了非 2xx。
 *
 * 为什么要单独一个错误类型：页面过去统一写 `fetchX(...).catch(() => null)`
 * 再 `notFound()`，于是「**服务挂了**」与「**这条数据本来就没有**」
 * 变成同一个 404。运维和用户都分不清真相，排查时只会怀疑自己的 URL 写错了。
 *
 * 现在取数失败一律抛这个错误，交给 `app/error.tsx` 渲染成「服务暂时不可用」，
 * `notFound()` 只留给「上游明确说了：这段时间没有数据」。
 */
export class UpstreamApiError extends Error {
  /** 上游返回的 HTTP 状态码；网络层失败（连不上/超时）时为 null。 */
  readonly status: number | null;

  constructor(message: string, status: number | null, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'UpstreamApiError';
    this.status = status;
  }

  /** 交给 Next 的错误摘要（digest），客户端 `error.tsx` 据此切换文案。 */
  get digest(): string {
    return UPSTREAM_ERROR_DIGEST;
  }
}

/**
 * 取数的安全包装：只吞掉「上游不可达」，其它错误照常抛出。
 *
 * 用法：
 * ```ts
 * const res = await tryLoad(fetchCalendar(year));
 * if (!res) return <UpstreamUnavailable />;   // 上游没响应
 * if (res.data.days.length === 0) notFound(); // 上游说了：这段时间没数据
 * ```
 *
 * 两者的区别很重要：**上游挂了**渲染降级面板，**确实没有数据**才 404。
 * 过去页面一律 `.catch(() => null)` 再 `notFound()`，于是「服务挂了」
 * 被伪装成「没有这一页」，用户与运维都去查错的方向。
 */
export async function tryLoad<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof UpstreamApiError) return null;
    throw err;
  }
}
