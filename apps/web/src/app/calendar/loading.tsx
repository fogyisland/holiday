import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

/**
 * 万年历各页的加载态。
 *
 * ## 为什么只放在**动态**路由段下
 *
 * `loading.tsx` 会在段外层加一个 Suspense 边界。对**静态预渲染**的页面，
 * 这个边界在构建期不会解析完——最终产物里 `<main>` 里只剩骨架，
 * 正文要等浏览器端 hydration 才出现。
 *
 * 那意味着搜索引擎抓到的是一张空骨架：站点十几张内容页的正文全部丢失。
 * （实测：`/pension` 的静态 HTML 从 40705 字节的完整正文变成 42830 字节的骨架。）
 *
 * 所以 `loading.tsx` **只放在动态渲染的路由段**：
 * 动态页本来就是请求期渲染，正文本来就要等一会儿，给个骨架是净收益；
 * 静态页则保持完整正文在 HTML 里。
 */
export default function Loading() {
  return <LoadingSkeleton />;
}
