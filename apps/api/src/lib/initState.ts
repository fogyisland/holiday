import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * 系统初始化状态的持久化标记。
 *
 * `/init` 完成初始化后会把 `is_initialized=true` 写入仓库根 `.env`：
 * - 服务端据此在**未初始化**时把所有页面请求重定向到 `/init`；
 * - 初始化完成后 `/init` 被锁定，再访问会重定向回默认首页 `/`。
 *
 * 除了 `.env` 标记，数据库里的 `system_settings.initialized` 与用户数
 * 同样被视为「已初始化」——老部署没有 `.env` 标记也能正常工作。
 */
export const INITIALIZED_ENV_KEY = 'is_initialized';

/**
 * 解析 `.env` 里的一行。
 *
 * 返回 `null` 表示「这行不带键值对」（空行、注释、格式不对）。
 *
 * 要处理的写法：
 * - `KEY=value`
 * - `export KEY=value`（shell 风格）
 * - `KEY="带 空格 的值"` / `KEY='原样保留 # 号'`
 * - `KEY=value # 行内注释`（未加引号时）
 */
function parseEnvLine(line: string): { key: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  // 允许 `export KEY=value` 写法（过去读不出来，键名会变成 'export KEY'）。
  const body = trimmed.replace(/^export\s+/, '');
  const eq = body.indexOf('=');
  if (eq === -1) return null;

  const key = body.slice(0, eq).trim();
  if (!key) return null;

  const raw = body.slice(eq + 1).trim();
  // 成对的引号：引号内的内容原样保留（含 `#` 与空格）。
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) {
    return { key, value: raw.slice(1, -1) };
  }
  if (raw.length >= 2 && raw.startsWith("'") && raw.endsWith("'")) {
    return { key, value: raw.slice(1, -1) };
  }
  // 未加引号：` #` 之后是行内注释。
  const commentAt = raw.indexOf(' #');
  const value = commentAt >= 0 ? raw.slice(0, commentAt).trim() : raw;
  return { key, value };
}

/**
 * 读取 `.env` 文件中某个键的值（忽略注释与空行，去掉首尾引号）。
 *
 * 重复键取**最后一个**——与 dotenv（`process.loadEnvFile`）的语义一致。
 * 过去这里取第一个，同一个文件里写两遍就会和真正生效的值相反。
 */
export function readEnvFileValue(envFile: string | null | undefined, key: string): string | null {
  if (!envFile || !existsSync(envFile)) return null;
  try {
    const content = readFileSync(envFile, 'utf8');
    let found: string | null = null;
    for (const line of content.split(/\r?\n/)) {
      const parsed = parseEnvLine(line);
      if (parsed && parsed.key === key) found = parsed.value;
    }
    return found;
  } catch {
    return null;
  }
}

/**
 * 写入或更新 `.env` 中的某个键，保留其余行（如 MYSQL_URL、DB_BACKEND）与换行风格。
 * 文件不存在时创建。
 *
 * ## 为什么必须原子写
 *
 * 之前的实现是「读出来 → 改 → `writeFileSync` 写回」。`writeFileSync` 会**先截断**
 * 文件再写内容，所以进程如果在两步之间被杀（OOM、部署、磁盘写满），
 * `.env` 就变成了空文件或半截文件。
 *
 * 后果非常严重：`.env` 里没了 `MYSQL_URL`，`shouldUseMysql` 会**静默回退 SQLite**，
 * 站点于是对着一个**空的**数据库跑起来——数据分家，且没有任何报错。
 *
 * 所以这里改成「写临时文件 → `rename` 原子替换」：rename 在同一文件系统内是原子的，
 * 读到的要么是旧文件、要么是新文件，不存在中间态。
 */
export function writeEnvFileValue(envFile: string, key: string, value: string): void {
  const exists = existsSync(envFile);
  const content = exists ? readFileSync(envFile, 'utf8') : '';
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content === '' ? [] : content.split(/\r?\n/);
  const lineRe = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`);

  let replaced = false;
  const out: string[] = [];
  for (const line of lines) {
    if (!replaced && lineRe.test(line)) {
      out.push(`${key}=${value}`);
      replaced = true;
    } else {
      out.push(line);
    }
  }
  if (!replaced) {
    // 去掉末尾空行后再追加，避免重复空行
    while (out.length > 0 && out[out.length - 1] === '') out.pop();
    out.push(`${key}=${value}`);
  }
  const next = `${out.join(eol)}${eol}`;

  const dir = dirname(envFile);
  const tmp = join(dir, `.${basename(envFile)}.tmp-${process.pid}-${Date.now()}`);
  try {
    // 保留原文件权限；新建时用 0600 —— 里面躺着 MYSQL_URL 的密码，
    // 0644 意味着全局可读。
    const mode = exists ? statSync(envFile).mode & 0o777 : 0o600;
    writeFileSync(tmp, next, { encoding: 'utf8', mode });
    renameSync(tmp, envFile);
  } catch (error) {
    try {
      rmSync(tmp, { force: true });
    } catch {
      // 临时文件删不掉也不能让它挡住原始错误
    }
    throw error;
  }
}

export interface InitState {
  /** 是否已完成初始化：`.env` 标记、数据库设置或已有用户任一为真。 */
  isInitialized(): Promise<boolean>;
  /** 初始化成功后调用：更新内存标记并写入 `.env` 的 `is_initialized=true`。 */
  markInitialized(): void;
}

export interface InitStateOptions {
  envFile?: string | null;
  /** 查询数据库里的初始化状态（设置项或用户数）。 */
  isDatabaseInitialized: () => Promise<boolean>;
  /** `.env` 写入失败时的告警回调（不阻断初始化流程）。 */
  onEnvWriteError?: (error: unknown) => void;
}

export function createInitState(options: InitStateOptions): InitState {
  const envFile = options.envFile ?? null;
  // 只在配置了 envFile 时读取环境变量标记：测试默认不传 envFile，避免被本机环境干扰。
  const envInitialized =
    envFile !== null &&
    (process.env[INITIALIZED_ENV_KEY] === 'true' ||
      readEnvFileValue(envFile, INITIALIZED_ENV_KEY) === 'true');
  let cached = envInitialized;

  return {
    async isInitialized(): Promise<boolean> {
      if (cached) return true;
      if (await options.isDatabaseInitialized()) {
        cached = true;
        return true;
      }
      return false;
    },
    markInitialized(): void {
      cached = true;
      if (!envFile) return;
      try {
        writeEnvFileValue(envFile, INITIALIZED_ENV_KEY, 'true');
      } catch (error) {
        options.onEnvWriteError?.(error);
      }
    },
  };
}
