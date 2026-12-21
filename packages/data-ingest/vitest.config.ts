import { defineConfig } from 'vitest/config';

/**
 * data-ingest 包的测试配置。
 *
 * 只关掉 vitest 的结果缓存：Windows 上写
 * `node_modules/.vite/vitest/results.json` 偶尔撞上 EBUSY（文件被
 * 索引器/杀软占用），会让「测试全绿但退出码为 1」——那是环境问题，
 * 但会让人误判 CI 失败。
 */
export default defineConfig({
  test: {
    cache: false,
    environment: 'node',
    env: { DB_BACKEND: 'sqlite' },
  },
});
