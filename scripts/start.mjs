#!/usr/bin/env node
/**
 * 统一启动入口（`npm start`）—— `scripts/api.sh` 的跨平台版本。
 *
 * 行为：
 *   1. 以仓库根目录为工作目录（`.env`、`data/holiday.db`、`apps/web` 都相对根目录解析）；
 *   2. 未显式设置时补齐默认环境变量（PORT / HOST / LOG_LEVEL / WEB_APP_DIR / DB_PATH）；
 *   3. 缺少依赖或依赖树与锁文件不一致时执行 `npm ci`；
 *   4. 构建产物缺失或源码指纹变化时自动完整构建（shared / db / api / web）；
 *   5. 站点未构建时只提供 API，并提示构建命令；
 *   6. 启动 `apps/api/dist/server.js`，转发 SIGTERM / SIGINT 并等待其优雅停机。
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnvValue } from './env-utils.mjs';
import { checkBuildState, writeBuildFingerprint } from './build-state.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const serverEntry = join(root, 'apps', 'api', 'dist', 'server.js');

function readDefaultPort() {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const port = pkg?.config?.port;
    if (typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65536) {
      return port;
    }
  } catch {
    // 读取失败时退回固定默认端口
  }
  return 3856;
}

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

function runNpm(args, label) {
  console.log(`[start] ${label}：npm ${args.join(' ')}`);
  const runner = resolveNpmRunner(args);
  const result = spawnSync(runner.command, runner.args, {
    cwd: root,
    stdio: 'inherit',
    shell: runner.shell,
  });
  if (result.error) {
    console.error(`[start] 无法启动 npm ${args.join(' ')}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[start] ${label}失败（exit=${result.status ?? 'unknown'}）`);
    process.exit(result.status ?? 1);
  }
}

function readPackageVersion(packageJsonPath) {
  try {
    const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
}

/** 收集根包与所有 workspace 声明的直接依赖名，用于校验安装版本是否与锁文件一致。 */
function collectWorkspaceDependencies() {
  const names = new Set();
  const packageFiles = [join(root, 'package.json')];
  for (const group of ['apps', 'packages']) {
    const groupDir = join(root, group);
    if (!existsSync(groupDir)) continue;
    for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgFile = join(groupDir, entry.name, 'package.json');
      if (existsSync(pkgFile)) packageFiles.push(pkgFile);
    }
  }
  for (const file of packageFiles) {
    try {
      const pkg = JSON.parse(readFileSync(file, 'utf8'));
      for (const name of Object.keys({
        ...pkg.dependencies,
        ...pkg.devDependencies,
        ...pkg.optionalDependencies,
      })) {
        names.add(name);
      }
    } catch (error) {
      console.error(`[start] 读取 ${file} 失败：${error.message}`);
    }
  }
  return [...names];
}

/**
 * 检查依赖树是否与 package-lock.json 一致。
 * 典型场景：升级依赖后沿用旧 node_modules，导致 SDK 解析到嵌套的 zod v3、
 * 业务代码解析到 zod v4，tsc 报类型不兼容（TS2322）。发现不一致时自动重装。
 */
function checkDependencyTree() {
  if (!existsSync(join(root, 'node_modules'))) {
    return { isFresh: false, reason: '未安装 node_modules' };
  }
  if (existsSync(join(root, 'node_modules', '@modelcontextprotocol', 'sdk', 'node_modules', 'zod'))) {
    return { isFresh: false, reason: '@modelcontextprotocol/sdk 下存在嵌套 zod（旧依赖树残留）' };
  }
  const lockPath = join(root, 'package-lock.json');
  if (!existsSync(lockPath)) return { isFresh: true, reason: '' };

  let lock;
  try {
    lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  } catch (error) {
    console.error(`[start] package-lock.json 解析失败：${error.message}`);
    return { isFresh: false, reason: 'package-lock.json 无法解析' };
  }
  const lockPackages = lock.packages ?? {};
  for (const name of collectWorkspaceDependencies()) {
    const expected = lockPackages[`node_modules/${name}`]?.version;
    if (!expected) continue;
    const installed = readPackageVersion(join(root, 'node_modules', ...name.split('/'), 'package.json'));
    // 未提升到根目录的依赖可能合法嵌套在 workspace 下，不据此误判。
    if (installed === null) continue;
    if (installed !== expected) {
      return { isFresh: false, reason: `${name} 已安装 ${installed}，锁文件要求 ${expected}` };
    }
  }
  return { isFresh: true, reason: '' };
}

function resolveWebAppDir() {
  if (process.env.WEB_APP_DIR === '') return null;
  if (process.env.WEB_APP_DIR !== undefined) return resolve(root, process.env.WEB_APP_DIR);
  return join(root, 'apps', 'web');
}

function ensureBuildArtifacts(webAppDir) {
  const dependencyState = checkDependencyTree();
  let shouldBuild = false;
  if (!dependencyState.isFresh) {
    console.log(`[start] 依赖树与锁文件不一致（${dependencyState.reason}），执行 npm ci ...`);
    runNpm(['ci', '--no-audit', '--no-fund'], '安装依赖');
    shouldBuild = true;
  }

  const buildState = checkBuildState(root, { webAppDir });
  if (!shouldBuild && buildState.isFresh) return;

  const reason = buildState.isFresh ? '依赖已更新' : buildState.reason;
  console.log(`[start] ${reason}，开始构建全部产物（含站点前端）...`);
  runNpm(['run', 'build'], '构建全部产物');
  writeBuildFingerprint(root);
}

function buildEnv() {
  const env = { ...process.env };
  env.PORT = env.PORT || String(readDefaultPort());
  env.HOST = env.HOST || '0.0.0.0';
  env.LOG_LEVEL = env.LOG_LEVEL || 'info';
  env.WEB_APP_DIR = env.WEB_APP_DIR !== undefined ? env.WEB_APP_DIR : join(root, 'apps', 'web');
  env.DB_PATH = env.DB_PATH || join(root, 'data', 'holiday.db');
  try {
    mkdirSync(dirname(env.DB_PATH), { recursive: true });
  } catch (error) {
    console.error(`[start] 无法创建数据库目录 ${dirname(env.DB_PATH)}: ${error.message}`);
    process.exit(1);
  }
  return env;
}

function isWebBuilt(webAppDir) {
  if (!webAppDir) return null;
  return existsSync(join(webAppDir, '.next', 'BUILD_ID'));
}

function main() {
  if (!process.env.SITE_URL) {
    const siteUrl = readEnvValue(root, 'SITE_URL');
    if (siteUrl) process.env.SITE_URL = siteUrl;
  }
  ensureBuildArtifacts(resolveWebAppDir());
  const env = buildEnv();

  const webBuilt = isWebBuilt(env.WEB_APP_DIR);
  if (webBuilt === false) {
    console.log('[start] 站点构建产物缺失，仅提供 API；需要站点请执行：npm run build --workspace @holiday/web');
  }

  console.log(
    `[start] 启动服务 http://${env.HOST}:${env.PORT}（sqlite 回退路径: ${env.DB_PATH}，实际后端由 .env 决定, log: ${env.LOG_LEVEL}, web: ${env.WEB_APP_DIR || 'none'}）`,
  );

  const child = spawn(process.execPath, [serverEntry], {
    cwd: root,
    env,
    stdio: 'inherit',
  });

  let isShuttingDown = false;
  const handleSignal = (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[start] 收到 ${signal}，等待服务优雅停机 ...`);
    // Windows 控制台信号本身会送达同组的子进程，直接 kill 反而会跳过优雅停机。
    if (process.platform !== 'win32' && child.exitCode === null && !child.killed) {
      child.kill(signal);
    }
  };
  process.on('SIGINT', () => handleSignal('SIGINT'));
  process.on('SIGTERM', () => handleSignal('SIGTERM'));

  child.on('error', (error) => {
    console.error(`[start] 无法启动服务进程：${error.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    if (signal) {
      console.error(`[start] 服务进程被信号 ${signal} 终止`);
      process.exit(1);
    }
    process.exit(code ?? 0);
  });
}

main();
