import type { PublicUser } from '@holiday/shared';

/**
 * 当前登录用户的**单例**读取。
 *
 * ## 为什么要有它
 *
 * 站上有两个组件需要知道「当前是谁」：`HeaderAccountNav`（顶栏）与
 * `LoginPromptBanner`（工具页的登录引导条）。它们过去各自发一次
 * `GET /api/v1/auth/me`，于是：
 *
 * - `/calculator`、`/pension`、`/schedule`、`/timetable`、`/subjects`
 *   这些同时挂了顶栏与引导条的页面，**同一个接口请求两次**；
 * - 未登录时这两个 401 会在**每一个页面**的控制台里刷红。
 *
 * 现在全站共用一个模块级缓存：第一个组件发起请求，后来者复用同一个 Promise。
 * 客户端路由跳转不再重复请求。
 *
 * ## 为什么不在根布局里读会话
 *
 * 根布局是服务端组件，用 `cookies()` 读会话当然最干净 ——
 * 但 `cookies()` 会让**所有页面**变成动态渲染，静态页的正文就不在 HTML 里了
 * （搜索引擎抓到的是空壳）。为了一个登录态不值得。
 *
 * ## 缓存的失效
 *
 * 登录 / 登出 / 改密码后调用 `clearCurrentUserCache()`。
 */

/** 已加载的用户；`undefined` 表示还没查过。 */
let cachedUser: PublicUser | null | undefined = undefined;

/** 正在进行的请求，避免并发重复发起。 */
let inflight: Promise<PublicUser | null> | null = null;

/**
 * 读取当前登录用户（未登录返回 null）。
 *
 * 失败一律降级为「未登录」：登录态只影响顶栏显示，不该让页面报错。
 */
export function fetchCurrentUser(): Promise<PublicUser | null> {
  if (cachedUser !== undefined) return Promise.resolve(cachedUser);
  if (inflight) return inflight;

  inflight = fetch('/api/v1/auth/me', { cache: 'no-store' })
    .then(async (res) => {
      if (res.status === 401) return null;
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as {
        data?: { user?: PublicUser };
      } | null;
      return body?.data?.user ?? null;
    })
    .catch(() => null)
    .then((user) => {
      cachedUser = user;
      inflight = null;
      return user;
    });
  return inflight;
}

/** 清空缓存（登录 / 登出 / 改密码后调用）。 */
export function clearCurrentUserCache(): void {
  cachedUser = undefined;
  inflight = null;
}
