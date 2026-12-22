import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * `.env` 文件读写与模板生成。
 *
 * `.env.example` 是唯一模板：初始化成功（/init）或后台「环境配置」保存时，
 * 都按模板生成/更新根目录 `.env`，保留模板注释，只把已配置的项取消注释并写入值。
 * 写入使用临时文件 + rename 原子替换，并保留 `.env.bak` 备份。
 */
export const INITIALIZED_ENV_KEY = 'is_initialized';

export interface EnvAssignment {
  key: string;
  value: string;
  isCommented: boolean;
}

function parseValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  // 未加引号：` #` 之后是行内注释。
  const commentAt = trimmed.indexOf(' #');
  return commentAt >= 0 ? trimmed.slice(0, commentAt).trim() : trimmed;
}

function parseAssignment(line: string, allowComment: boolean): EnvAssignment | null {
  const cleaned = line.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;

  let isCommented = false;
  let body = cleaned;
  if (cleaned.startsWith('#')) {
    if (!allowComment) return null;
    isCommented = true;
    body = cleaned.replace(/^#\s*/, '');
  }
  body = body.replace(/^export\s+/, '');
  const eq = body.indexOf('=');
  if (eq === -1) return null;
  const key = body.slice(0, eq).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return null;
  return { key, value: parseValue(body.slice(eq + 1)), isCommented };
}

/** 解析 `.env` 中的生效赋值行（忽略注释行）。 */
export function parseEnvLine(line: string): { key: string; value: string } | null {
  const parsed = parseAssignment(line, false);
  return parsed ? { key: parsed.key, value: parsed.value } : null;
}

/** 解析 `.env.example` 模板行，同时识别被注释的 `# KEY=value` 占位。 */
export function parseEnvTemplateLine(line: string): EnvAssignment | null {
  return parseAssignment(line, true);
}

/** 读取 `.env` 文件全部生效键值；重复键取最后一个（与 dotenv 一致）。 */
export function readEnvFileValues(envFile: string | null | undefined): Record<string, string> {
  if (!envFile || !existsSync(envFile)) return {};
  try {
    const values: Record<string, string> = {};
    for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const parsed = parseEnvLine(line);
      if (parsed) values[parsed.key] = parsed.value;
    }
    return values;
  } catch {
    return {};
  }
}

/** 读取 `.env` 文件中某个键的值；不存在返回 null。 */
export function readEnvFileValue(envFile: string | null | undefined, key: string): string | null {
  const values = readEnvFileValues(envFile);
  return Object.prototype.hasOwnProperty.call(values, key) ? (values[key] ?? null) : null;
}

/** 将值格式化为 `.env` 赋值右侧：简单值原样，含空白 / 引号 / # 时加引号。 */
export function formatEnvValue(value: string): string {
  if (value === '') return '';
  if (!/[\s"'#\\]/.test(value)) return value;
  if (!value.includes("'") && !/[\r\n]/.test(value)) return `'${value}'`;
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return `"${escaped}"`;
}

/**
 * 按 `.env.example` 模板生成 `.env` 内容：
 * - 保留模板里的全部注释与空行；
 * - `values` 中有非空值的键：取消注释并写入 `KEY=value`；
 * - `values` 中为空或未出现的键：保持模板原样（通常是注释占位）；
 * - `values` 里模板之外的键（旧 `.env` 自定义配置）：追加到文件末尾保留。
 */
export function renderEnvFromExample(
  exampleContent: string,
  values: Record<string, string | undefined>,
): string {
  const normalized = exampleContent.replace(/^\uFEFF/, '');
  const eol = normalized.includes('\r\n') ? '\r\n' : '\n';
  const lines = normalized.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const seen = new Set<string>();
  const output: string[] = [];
  for (const line of lines) {
    const parsed = parseEnvTemplateLine(line);
    if (parsed && Object.prototype.hasOwnProperty.call(values, parsed.key)) {
      seen.add(parsed.key);
      const value = values[parsed.key];
      if (value === undefined || value === '') {
        output.push(parsed.isCommented ? line : `# ${parsed.key}=${parsed.value}`);
        continue;
      }
      output.push(`${parsed.key}=${formatEnvValue(value)}`);
      continue;
    }
    output.push(line);
  }

  const extras = Object.entries(values).filter(
    ([key, value]) => !seen.has(key) && typeof value === 'string' && value !== '',
  );
  if (extras.length > 0) {
    if (output.length > 0 && output[output.length - 1] !== '') output.push('');
    output.push('# ===== 模板之外保留的配置 =====');
    for (const [key, value] of extras) {
      output.push(`${key}=${formatEnvValue(value ?? '')}`);
    }
  }
  return output.length > 0 ? `${output.join(eol)}${eol}` : '';
}

/** 原子写入 `.env`，可选先把旧文件备份为 `.env.bak`。 */
export function writeEnvFileContent(
  envFile: string,
  content: string,
  options: { backup?: boolean } = {},
): { backupPath: string | null } {
  const exists = existsSync(envFile);
  let backupPath: string | null = null;
  if (options.backup !== false && exists) {
    backupPath = `${envFile}.bak`;
    copyFileSync(envFile, backupPath);
  }

  const dir = dirname(envFile);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.${basename(envFile)}.tmp-${process.pid}-${Date.now()}`);
  try {
    writeFileSync(tmp, content, { encoding: 'utf8', mode: 0o600 });
    try {
      chmodSync(tmp, 0o600);
    } catch {
      // Windows 等平台 chmod 不可用时忽略
    }
    renameSync(tmp, envFile);
  } catch (error) {
    try {
      rmSync(tmp, { force: true });
    } catch {
      // 临时文件删不掉也不能让它挡住原始错误
    }
    throw error;
  }
  return { backupPath };
}

/**
 * 写入或更新 `.env` 中的某个键（保留其余行与换行风格，不生成备份）。
 * 用于没有 `.env.example` 模板时的向后兼容路径。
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
      out.push(`${key}=${formatEnvValue(value)}`);
      replaced = true;
    } else {
      out.push(line);
    }
  }
  if (!replaced) {
    while (out.length > 0 && out[out.length - 1] === '') out.pop();
    out.push(`${key}=${formatEnvValue(value)}`);
  }
  const next = `${out.join(eol)}${eol}`;
  writeEnvFileContent(envFile, next, { backup: false });
}

export interface WriteEnvFromTemplateOptions {
  envFile: string;
  envExampleFile?: string | null;
  /** 显式覆盖值：'' 表示清空（模板保持注释），undefined 表示不修改。 */
  overrides?: Record<string, string | undefined>;
  /** 用于补齐模板中缺失但运行时已生效的值，默认 process.env。 */
  runtimeEnv?: NodeJS.ProcessEnv;
  /** 是否生成 `.env.bak` 备份，默认 true。 */
  backup?: boolean;
}

/**
 * 读取 `.env.example` 模板，合并现有 `.env`、运行时环境变量与显式覆盖值，
 * 生成并原子写入新的 `.env`。返回生成的完整内容。
 */
export function writeEnvFileFromTemplate(options: WriteEnvFromTemplateOptions): {
  envPath: string;
  content: string;
  backupPath: string | null;
} {
  const envPath = options.envFile;
  const examplePath = options.envExampleFile ?? join(dirname(envPath), '.env.example');
  const existing = readEnvFileValues(envPath);
  const runtime = options.runtimeEnv ?? process.env;

  let template = '';
  if (existsSync(examplePath)) {
    template = readFileSync(examplePath, 'utf8');
  } else if (existsSync(envPath)) {
    template = readFileSync(envPath, 'utf8');
  }

  const templateKeys = new Set<string>();
  for (const line of template.split(/\r?\n/)) {
    const parsed = parseEnvTemplateLine(line);
    if (parsed) templateKeys.add(parsed.key);
  }

  const values: Record<string, string | undefined> = { ...existing };
  for (const key of templateKeys) {
    if ((values[key] === undefined || values[key] === '') && runtime[key]) {
      values[key] = runtime[key];
    }
  }
  if (options.overrides) {
    for (const [key, value] of Object.entries(options.overrides)) {
      if (value === undefined) continue;
      values[key] = value;
    }
  }

  const content = renderEnvFromExample(template, values);
  const { backupPath } = writeEnvFileContent(envPath, content, { backup: options.backup !== false });
  return { envPath, content, backupPath };
}
