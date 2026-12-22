import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  // Vite 8 默认用 Oxc 做 TS/JSX 转换（esbuild 选项已弃用）。
  oxc: {
    jsx: {
      runtime: 'automatic',
      importSource: 'react',
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    // `cache: false` 关掉 vitest 的结果缓存文件。
    // Windows 上写 `node_modules/.vite/vitest/results.json` 偶尔会撞上
    // EBUSY（文件被索引器/杀软占用），导致「测试全绿但退出码为 1」——
    // 那是环境问题，不是代码问题，但会让人误判 CI 失败。
    cache: false,
    // `test/` 放页面/组件测试；`src/` 允许纯逻辑模块把单测与实现放在一起（co-located）。
    include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    // 统一在每个用例后卸载 React 树（globals: false 下 RTL 不会自动 cleanup）。
    setupFiles: ['./test/setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
