#!/usr/bin/env node
/**
 * 统一启动入口（`npm start`）—— `scripts/api.sh` 的跨平台版本。
 *
 * 行为：
 *   1. 以仓库根目录为工作目录（`.env`、`data/holiday.db`、`apps/web` 都相对根目录解析）；
 *   2. 未显式设置时补齐默认环境变量（PORT / HOST / LOG_LEVEL / WEB_APP_DIR / DB_PATH）；
 *   3. 缺少依赖时执行 `npm ci`，缺少 dist 构建产物时自动构建 shared / db / api；
 *   4. 站点未构建时只提供 API，并提示构建命令；
 *   5. 启动 `apps/api/dist/server.js`，转发 SIGTERM / SIGINT 并等待其优雅停机。
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

function ensureBuildArtifacts() {
  const hasNodeModules = existsSync(join(root, 'node_modules'));
  if (!hasNodeModules) {
    runNpm(['ci', '--no-audit', '--no-fund'], '安装依赖');
  }

  const required = [
    join(root, 'packages', 'shared', 'dist'),
    join(root, 'packages', 'db', 'dist'),
    serverEntry,
  ];
  const missing = required.filter((path) => !existsSync(path));
  if (missing.length === 0) return;

  console.log('[start] 检测到构建产物缺失，开始构建后端 ...');
  runNpm(['run', 'build', '--workspace', '@holiday/shared'], '构建 @holiday/shared');
  runNpm(['run', 'build', '--workspace', '@holiday/db'], '构建 @holiday/db');
  runNpm(['run', 'build', '--workspace', '@holiday/api'], '构建 @holiday/api');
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
  ensureBuildArtifacts();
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
