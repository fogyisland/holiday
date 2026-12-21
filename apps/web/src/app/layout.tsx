import type { Metadata } from 'next';
import { DEFAULT_PORT } from '@holiday/shared/port';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { todayInShanghai } from '@/lib/date';
import { getSolarTerm, solarTermCssVars, type SolarTerm } from '@/lib/solarTerms';
import './globals.css';

/** 站点对外地址（构建时内联）：优先 SITE_URL，否则由端口单一真相源派生。 */
const SITE_URL = process.env.SITE_URL ?? `http://localhost:${DEFAULT_PORT}`;

/**
 * 站点级 metadata。子页面各自 `export const metadata` 只给一个 `title` 字符串，
 * 会自动套进这里的 `template`（`'%s · 节假日'`），所以每页不必重复站名。
 *
 * `metadataBase` 是 openGraph / sitemap 把相对 URL 变绝对 URL 的锚点。
 * 缺了它 Next.js 会在 build 时告警并退回 localhost，线上的分享卡片就会指向本地。
 */
export const metadata: Metadata = {
  title: { default: '节假日 · 黄历 · 万年历 · 薪酬计算', template: '%s · 节假日' },
  description:
    '免费开源的中国节假日与万年历数据服务：法定节假日、调休、1900–2100 年农历干支节气，' +
    '以 REST API 匿名开放，也可用在线工具直接查询。',
  openGraph: {
    siteName: '节假日',
    locale: 'zh_CN',
    type: 'website',
  },
  metadataBase: new URL(SITE_URL),
};

/**
 * 站点级结构化数据。
 *
 * `Organization` + `WebSite` 两段：前者告诉搜索引擎「这个站是什么机构、
 * 有什么服务」，后者给出站内搜索的入口。商务站的结构化数据比内容站更重要——
 * 搜索结果里能不能出现定价与端点信息，往往就取决于这两段。
 */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      name: '节假日',
      url: SITE_URL,
      description:
        '提供中国法定节假日、黄历、万年历与薪酬计算数据服务，以及面向开发者的 REST API。',
      serviceType: ['数据服务', 'REST API', '万年历', '黄历'],
    },
    {
      '@type': 'WebSite',
      name: '节假日',
      url: SITE_URL,
      inLanguage: 'zh-CN',
      description: '中国法定节假日、万年历与黄历数据服务。',
    },
  ],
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
        {/* 结构化数据放在 <body> 内：JSON-LD 在 body 里同样被搜索引擎识别，
            而这样 <body> 仍是根布局的唯一子节点，根布局的形状保持简单。 */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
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
