import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 构建状态指纹：用于判断 dist/.next 是否与当前源码一致。
 *
 * 部署场景下只上传源码覆盖服务器旧目录时，旧的 dist 和 .next 仍然存在；
 * 若只判断「文件是否存在」，会误以为构建产物有效，从而继续提供旧版页面。
 * 指纹写入 apps/api/dist 下（dist 不进入 up 部署包），上传源码后旧指纹仍在，
 * 与当前源码指纹不一致时由启动脚本触发完整重建。
 */
const SKIPPED_DIRS = new Set([
  'node_modules',
  'dist',
  '.next',
  '.turbo',
  'coverage',
  '.git',
  'up',
  'logs',
  'data',
  '.claude',
  '.superpowers',
  '.vscode',
  '.idea',
]);

const ROOT_FILES = ['package.json', 'package-lock.json', 'tsconfig.base.json', '.npmrc'];
const SOURCE_GROUPS = ['apps', 'packages'];
const SKIPPED_FILES = new Set(['next-env.d.ts']);

function collectFiles(root) {
  const files = [];
  for (const name of ROOT_FILES) {
    if (existsSync(join(root, name))) files.push(name);
  }
  for (const group of SOURCE_GROUPS) {
    const groupDir = join(root, group);
    if (!existsSync(groupDir)) continue;
    const stack = [groupDir];
    while (stack.length > 0) {
      const dir = stack.pop();
      let entries;
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!SKIPPED_DIRS.has(entry.name)) stack.push(full);
          continue;
        }
        if (!entry.isFile()) continue;
        if (SKIPPED_FILES.has(entry.name) || entry.name.endsWith('.tsbuildinfo')) continue;
        files.push(relative(root, full).replace(/\\/g, '/'));
      }
    }
  }
  return files.sort();
}

export function computeSourceFingerprint(root) {
  const hash = createHash('sha256');
  for (const file of collectFiles(root)) {
    hash.update(file);
    hash.update('\0');
    try {
      hash.update(readFileSync(join(root, file)));
    } catch {
      // 文件读取失败时仍保持路径参与哈希，避免静默通过
    }
    hash.update('\0');
  }
  return hash.digest('hex');
}

export function buildFingerprintPath(root) {
  return join(root, 'apps', 'api', 'dist', '.build-fingerprint');
}

export function readBuildFingerprint(root) {
  try {
    return readFileSync(buildFingerprintPath(root), 'utf8').trim() || null;
  } catch {
    return null;
  }
}

export function writeBuildFingerprint(root) {
  const target = buildFingerprintPath(root);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${computeSourceFingerprint(root)}\n`, 'utf8');
}

/**
 * 检查构建产物是否完整，且是否与当前源码一致。
 * @param {string} root 仓库根目录
 * @param {{ webAppDir?: string | null }} [options] 站点目录；传空值表示仅 API 模式
 */
export function checkBuildState(root, options = {}) {
  const webAppDir =
    options.webAppDir === undefined
      ? join(root, 'apps', 'web')
      : options.webAppDir === null || options.webAppDir === ''
        ? null
        : resolve(root, options.webAppDir);

  const required = [
    join(root, 'packages', 'shared', 'dist'),
    join(root, 'packages', 'db', 'dist'),
    join(root, 'apps', 'api', 'dist', 'server.js'),
  ];
  if (webAppDir) required.push(join(webAppDir, '.next', 'BUILD_ID'));
  if (required.some((path) => !existsSync(path))) {
    return { isFresh: false, reason: '构建产物缺失' };
  }
  const stored = readBuildFingerprint(root);
  if (!stored) return { isFresh: false, reason: '缺少构建指纹（旧版构建产物）' };
  if (stored !== computeSourceFingerprint(root)) {
    return { isFresh: false, reason: '源码已更新，构建产物已过期' };
  }
  return { isFresh: true, reason: '' };
}

function runCli() {
  const [command, extra] = process.argv.slice(2);
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  if (command === 'write') {
    writeBuildFingerprint(root);
    console.log('[build-state] 已写入构建指纹');
    return;
  }
  if (command === 'check') {
    const state = checkBuildState(root, extra === undefined ? {} : { webAppDir: extra });
    if (state.isFresh) {
      console.log('[build-state] 构建产物与源码一致');
      return;
    }
    console.error(`[build-state] ${state.reason}`);
    process.exitCode = 1;
    return;
  }
  console.error('用法：node scripts/build-state.mjs <check [webAppDir] | write>');
  process.exitCode = 1;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) runCli();
