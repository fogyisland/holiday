import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * `loading.tsx` 的摆放位置（回归防线）。
 *
 * ## 它为什么会出事
 *
 * `loading.tsx` 会在段外层加一个 Suspense 边界。对**静态预渲染**的页面，
 * 这个边界在构建期不解析完——产物 HTML 里 `<main>` 只剩骨架，
 * 正文要等浏览器端 hydration 才出现。
 *
 * 那意味着搜索引擎抓到的是一张空骨架：站点十几张内容页的正文全部丢失。
 * 实测：`/pension` 的静态 HTML 从 40705 字节的完整正文变成 42830 字节的骨架。
 *
 * ## 规则
 *
 * - **禁止**在 `app/` 根目录放 `loading.tsx`：它会作用于**所有**路由，
 *   包括十几张静态内容页。
 * - `loading.tsx` 只允许放在**动态渲染**的路由段里
 *   （段目录下的页面都声明了 `force-dynamic` 或带 `revalidate` 的按需渲染）。
 */
const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'app');

function findLoadingFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) findLoadingFiles(p, acc);
    else if (name === 'loading.tsx') acc.push(p);
  }
  return acc;
}

/** 段目录下的页面是否声明了动态渲染。 */
function segmentIsDynamic(segmentDir: string): boolean {
  const pageFile = join(segmentDir, 'page.tsx');
  if (!existsSync(pageFile)) return true; // 没有 page 的段（纯布局段）不产出页面
  const src = readFileSync(pageFile, 'utf8');
  return (
    src.includes("dynamic = 'force-dynamic'") ||
    src.includes('dynamic = "force-dynamic"') ||
    src.includes('export const revalidate')
  );
}

describe('loading.tsx 的位置', () => {
  const loadingFiles = findLoadingFiles(APP_DIR);

  it('app/ 根目录不能有 loading.tsx（会波及所有静态页）', () => {
    expect(existsSync(join(APP_DIR, 'loading.tsx'))).toBe(false);
  });

  it('每个 loading.tsx 都必须在动态渲染的路由段下', () => {
    const offenders: string[] = [];
    for (const file of loadingFiles) {
      const segmentDir = dirname(file);
      if (!segmentIsDynamic(segmentDir)) {
        offenders.push(relative(APP_DIR, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('动态数据页确实配了加载态（客户端路由跳转不再白屏）', () => {
    const expected = [
      'calendar/loading.tsx',
      'almanac/[date]/loading.tsx',
      'holidays/[year]/loading.tsx',
      'horoscope/[sign]/loading.tsx',
    ];
    const actual = loadingFiles.map((f) => relative(APP_DIR, f)).map((p) => p.split('\\').join('/'));
    for (const want of expected) {
      expect(actual).toContain(want);
    }
  });
});
