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
    // 统一端口后，API 与站点同在一个端口：Fastify 是对外入口，
    // 站点渲染在同一进程内。Next 的服务端取数直接打 API 的原生路由。
    API_BASE_URL: process.env.API_BASE_URL ?? `http://127.0.0.1:${PORT}`,
    // sitemap / robots / openGraph 里的绝对 URL 锚点。与 API_BASE_URL 一样在这里
    // 显式声明并给出兜底，否则忘了配环境变量时会静默生成指向 localhost 的站点地图。
    SITE_URL: process.env.SITE_URL ?? `http://localhost:${PORT}`,
  },
  experimental: {
    // clsx 是纯 barrel 导出，走 optimizePackageImports 可以让 Next 只打进实际用到的
    // 那个函数，省掉几 KB。仅此一项——这里不是放实验性开关的地方。
    optimizePackageImports: ['clsx'],
  },
};
module.exports = nextConfig;