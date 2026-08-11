/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  env: {
    API_BASE_URL: process.env.API_BASE_URL ?? 'http://localhost:4000',
    // sitemap / robots / openGraph 里的绝对 URL 锚点。与 API_BASE_URL 一样在这里
    // 显式声明并给出兜底，否则忘了配环境变量时会静默生成指向 localhost 的站点地图。
    SITE_URL: process.env.SITE_URL ?? 'http://localhost:3000',
  },
  experimental: {
    // clsx 是纯 barrel 导出，走 optimizePackageImports 可以让 Next 只打进实际用到的
    // 那个函数，省掉几 KB。仅此一项——这里不是放实验性开关的地方。
    optimizePackageImports: ['clsx'],
  },
};
module.exports = nextConfig;