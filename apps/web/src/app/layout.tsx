import type { Metadata } from 'next';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { todayInShanghai } from '@/lib/date';
import { getSolarTerm, solarTermCssVars, type SolarTerm } from '@/lib/solarTerms';
import './globals.css';

/**
 * 站点级 metadata。子页面各自 `export const metadata` 只给一个 `title` 字符串，
 * 会自动套进这里的 `template`（`'%s · 节假日'`），所以每页不必重复站名。
 *
 * `metadataBase` 是 openGraph / sitemap 把相对 URL 变绝对 URL 的锚点。
 * 缺了它 Next.js 会在 build 时告警并退回 localhost，线上的分享卡片就会指向本地。
 */
export const metadata: Metadata = {
  title: { default: '节假日 · 黄历 · 星座 · 薪酬计算', template: '%s · 节假日' },
  description: '中国节假日 / 黄历 / 星座 / 薪酬计算 — 节假日 团队维护',
  openGraph: {
    siteName: '节假日',
    locale: 'zh_CN',
    type: 'website',
  },
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
};

/**
 * 根布局（服务端组件）。除了挂 Header/Footer，还负责把**当日节气**的配色
 * 注入到 `<html>`：
 *
 *  - `data-season` / `data-term`：给 CSS 与测试一个可选择、可断言的钩子；
 *  - `style` 内联 CSS 变量：只输出当前这一个节气的 7 个变量，
 *    避免把 24 套色板全塞进样式表（既省字节，也不会和
 *    `lib/solarTerms.ts` 的数组产生漂移）。
 *
 * 时区：主题跟随北京时间的"今天"，与部署机器时区无关。
 *
 * 关于静态渲染：这里不加 `dynamic = 'force-dynamic'`。带 ISR / force-static 的
 * 页面会把主题固化在构建或上次 revalidate 的那一刻，最长滞后一个 revalidate
 * 周期（当前各页最长 86400s = 1 天）。对"每 15 天换一次色"的节气主题来说，
 * 这个精度足够，不值得为它牺牲全站静态化。
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const term = getSolarTerm(todayInShanghai());

  return (
    <html lang="zh-CN" data-season={term.season} data-term={term.slug} style={termStyle(term)}>
      <body className="flex min-h-screen flex-col bg-season-bg text-season-text">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}

/**
 * React 的 `style` prop 不收裸字符串，但自定义属性可以按 `--foo` 键名传。
 * 复用 `solarTermCssVars()` 生成的 `a:b;c:d` 串再拆开，
 * 保证注入内容与该函数的单测覆盖范围一致（只有一处真值来源）。
 */
function termStyle(term: SolarTerm): React.CSSProperties {
  const style: Record<string, string> = {};
  for (const pair of solarTermCssVars(term).split(';')) {
    const idx = pair.indexOf(':');
    style[pair.slice(0, idx)] = pair.slice(idx + 1);
  }
  return style as React.CSSProperties;
}
