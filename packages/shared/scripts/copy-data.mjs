import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 把 src/data 下的数据文件拷进 dist。
 *
 * 运行时用 fs 读 JSON（ESM 的 JSON import 需要 import attribute，
 * tsc 不会自动加），所以 dist 必须自带一份，否则部署时找不到数据。
 */
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = join(root, 'src', 'data');
const dest = join(root, 'dist', 'data');

mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log('[shared] 数据文件已拷贝到 dist/data');
