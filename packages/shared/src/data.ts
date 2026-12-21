import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/**
 * 读取选科要求数据文件。
 *
 * 为什么不直接 `import data from './data/major-groups.json'`：
 * ESM 的 JSON import 需要 `with { type: 'json' }` 属性，而 tsc 在
 * `module: ESNext` 下不会自动加上——运行时直接报 ERR_IMPORT_ATTRIBUTE_MISSING。
 * 这里改成用 fs 读，两个候选路径都试一下：
 * 1. `dist/data/…`（构建时由 scripts/copy-data.mjs 拷过来，dist 自包含）
 * 2. `src/data/…`（直接从源码跑时的兜底）
 */
export interface MajorGroupsData {
  version: string;
  source: string;
  note: string;
  groups: unknown[];
}

function loadMajorGroups(): MajorGroupsData {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, 'data', 'major-groups.json'),
    join(here, '..', 'src', 'data', 'major-groups.json'),
  ];

  for (const path of candidates) {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as MajorGroupsData;
    } catch {
      // 试下一个路径
    }
  }
  throw new Error(
    `找不到选科要求数据文件（试过：${candidates.join('、')}）。` +
      '构建产物缺少 dist/data 时请运行 npm run build --workspace @holiday/shared',
  );
}

export const majorGroupsData: MajorGroupsData = loadMajorGroups();
