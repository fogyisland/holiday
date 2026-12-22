/** @type {import('next').NextConfig} */

// 端口的真相源在仓库根 package.json 的 config.port——
// API 默认端口、启动脚本、这里都从那一个数字派生，改端口只改一处。
const { config = {} } = require('../../package.json');
const PORT = config.port ?? 3856;

const nextConfig = {
  // 不再输出 standalone：站点由 Fastify 在**同一个进程**里托管（见
  // `apps/api/src/lib/nextSite.ts`），对外只有一个端口。
  // 保持默认输出，`npm run start --workspace @holiday/web` 也能单独调试。
  reactStrictMode: true,
  env: {
    // 这里**只**放「构建期就该定死」的值。
    //
    // API_BASE_URL 故意**不**在这里：它在服务端是**请求期**才知道的东西
    // （部署时常改 PORT），一旦被 `env` 段内联进产物，改端口就会让所有
    // 取数页静默 404。运行时推导见 `src/lib/apiBase.ts`。
    //
    // SITE_URL 是 sitemap / robots / openGraph 里的绝对 URL 锚点，
    // 那些产物本身就是构建期生成的静态资源，所以放在这里是对的。
    // 但兜底值是本机地址 —— 生产部署**必须**显式配 SITE_URL，
    // 否则搜索引擎拿到的规范域名会指向 localhost。
    SITE_URL: process.env.SITE_URL ?? `http://localhost:${PORT}`,
  },
  experimental: {
    // clsx 是纯 barrel 导出，走 optimizePackageImports 可以让 Next 只打进实际用到的
    // 那个函数，省掉几 KB。仅此一项——这里不是放实验性开关的地方。
    optimizePackageImports: ['clsx'],
  },
  async headers() {
    return [
      {
        // HTML 页面与 RSC 响应禁止被反向代理长期缓存：
        // Next 静态预渲染页面默认下发 s-maxage=31536000，Nginx 一旦按它缓存，
        // 覆盖部署后仍会继续返回旧 HTML（甚至引用已删除的旧 chunk 导致 404）。
        // 静态资源（/_next/static 等）仍保留 Next 的 immutable 长缓存。
        source:
          '/((?!_next/|api/|favicon.ico|icon|apple-icon|robots.txt|sitemap.xml|manifest.webmanifest|opengraph-image).*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-cache, no-store, max-age=0, must-revalidate',
          },
        ],
      },
    ];
  },
};
module.exports = nextConfig;