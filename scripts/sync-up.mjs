#!/usr/bin/env node
/**
 * 本地质量门禁 + 部署包同步。
 *
 * 流程（对应 CLAUDE.md §5「部署包质量门禁」）：
 *   1. 本地依次执行 build / lint / typecheck / test，任一步失败立即退出，不生成部署包；
 *   2. 通过后把源码树（tracked + 未忽略的新文件）复制到 up/holiday/；
 *   3. 打印同步时间与文件数/体积。
 *
 * 部署包只包含源码与构建脚本（不含 dist/.next/node_modules/.env）。
 * 服务器覆盖上传后重启（`npm start` 或 `./scripts/api.sh`）即可：
 * 启动脚本会比对源码指纹，发现旧构建产物时自动执行 `npm run build`。
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnvValue } from './env-utils.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const destRoot = join(root, 'up', 'holiday');

/** 不进入部署包的路径前缀（开发/版本管理/部署包自身）。 */
const EXCLUDED_PREFIXES = ['up/', '.claude/', '.github/', 'docs/'];

const gateSteps = [
  { label: 'build', args: ['run', 'build'] },
  { label: 'lint', args: ['run', 'lint'] },
  { label: 'typecheck', args: ['run', 'typecheck'] },
  { label: 'test', args: ['test'] },
];

/**
 * 解析 npm 可执行入口：优先复用 `npm run` 注入的 npm_execpath，
 * 避免 Windows 上直接 spawn `npm.cmd` 触发的 EINVAL。
 */
function resolveNpmRunner(args) {
  const npmCli = process.env.npm_execpath;
  if (npmCli && existsSync(npmCli)) {
    return { command: process.execPath, args: [npmCli, ...args], shell: false };
  }
  if (process.platform === 'win32') {
    const bundled = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (existsSync(bundled)) {
      return { command: process.execPath, args: [bundled, ...args], shell: false };
    }
    return { command: 'npm.cmd', args, shell: true };
  }
  return { command: 'npm', args, shell: false };
}

function runGate() {
  for (const step of gateSteps) {
    console.log(`\n=== [质量门禁] npm ${step.args.join(' ')} ===`);
    const runner = resolveNpmRunner(step.args);
    const result = spawnSync(runner.command, runner.args, {
      cwd: root,
      stdio: 'inherit',
      shell: runner.shell,
    });
    if (result.error) {
      console.error(`[sync-up] 无法启动 npm ${step.args.join(' ')}: ${result.error.message}`);
      process.exit(1);
    }
    if (result.status !== 0) {
      console.error(`[sync-up] 质量门禁失败：${step.label}（exit=${result.status ?? 'unknown'}），已中止打包`);
      process.exit(result.status ?? 1);
    }
  }
}

function listSourceFiles() {
  const result = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.error || result.status !== 0) {
    const reason = result.error?.message ?? result.stderr ?? `exit=${result.status}`;
    console.error(`[sync-up] 无法枚举源码文件：${reason}`);
    process.exit(1);
  }
  return result.stdout
    .split('\0')
    .filter((file) => file.length > 0)
    .map((file) => file.replace(/\\/g, '/'))
    .filter((file) => !EXCLUDED_PREFIXES.some((prefix) => file.startsWith(prefix)))
    .filter((file) => existsSync(join(root, file)));
}

function copyPackage(files) {
  // 清空旧部署包，避免已删除的文件残留在目录里。
  rmSync(destRoot, { recursive: true, force: true });
  mkdirSync(destRoot, { recursive: true });

  let totalBytes = 0;
  for (const file of files) {
    const source = join(root, file);
    const target = join(destRoot, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    totalBytes += statSync(source).size;
  }
  return { count: files.length, totalBytes };
}

function main() {
  console.log(`[sync-up] 项目根目录：${root}`);
  // Next 构建期的 SITE_URL 从根目录 .env 读取，避免每次同步后 canonical / sitemap 回退到 localhost
  if (!process.env.SITE_URL) {
    const siteUrl = readEnvValue(root, 'SITE_URL');
    if (siteUrl) process.env.SITE_URL = siteUrl;
  }
  runGate();

  const files = listSourceFiles();
  if (files.length === 0) {
    console.error('[sync-up] 未找到可打包的源码文件');
    process.exit(1);
  }
  const { count, totalBytes } = copyPackage(files);
  console.log('\n=== 部署包已同步 ===');
  console.log(`目录：${relative(root, destRoot)}/`);
  console.log(`时间：${new Date().toISOString()}`);
  console.log(`文件数：${count}，体积：${(totalBytes / 1024).toFixed(1)} KB`);
}

main();
