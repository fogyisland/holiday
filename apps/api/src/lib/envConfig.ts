import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  parseEnvTemplateLine,
  readEnvFileValues,
  writeEnvFileFromTemplate,
} from './envFile.js';
import { shouldUseMysql } from './db.js';

export const DB_ENV_KEYS = [
  'DB_BACKEND',
  'MYSQL_URL',
  'MYSQL_HOST',
  'MYSQL_PORT',
  'MYSQL_USER',
  'MYSQL_PASSWORD',
  'MYSQL_DATABASE',
  'MYSQL_POOL_LIMIT',
] as const;

export interface PreparedEnvUpdate {
  overrides: Record<string, string>;
  nextEnv: NodeJS.ProcessEnv;
  resolvedBackend: 'mysql' | 'sqlite';
}

export type EnvFieldGroup = 'database' | 'server' | 'security' | 'status';
export type EnvFieldType = 'text' | 'password' | 'number' | 'select';

export interface EnvFieldMeta {
  key: string;
  group: EnvFieldGroup;
  label: string;
  type: EnvFieldType;
  secret?: boolean;
  editable: boolean;
  hint?: string;
  options?: string[];
}

export interface EnvFieldView extends EnvFieldMeta {
  value: string;
  hasValue: boolean;
}

export interface EnvConfigView {
  envFileName: string;
  exampleFileName: string;
  envExists: boolean;
  exampleExists: boolean;
  initialized: boolean;
  fields: EnvFieldView[];
}

export class EnvConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvConfigValidationError';
  }
}

/** 字段说明与校验规则：顺序与 `.env.example` 保持一致。 */
export const ENV_FIELDS: ReadonlyArray<EnvFieldMeta> = [
  {
    key: 'MYSQL_URL',
    group: 'database',
    label: 'MySQL 连接串（MYSQL_URL）',
    type: 'password',
    secret: true,
    editable: true,
    hint: '格式：mysql://用户:密码@主机:3306/库名；留空保持不变',
  },
  {
    key: 'MYSQL_HOST',
    group: 'database',
    label: 'MySQL 主机（MYSQL_HOST）',
    type: 'text',
    editable: true,
  },
  {
    key: 'MYSQL_PORT',
    group: 'database',
    label: 'MySQL 端口（MYSQL_PORT）',
    type: 'number',
    editable: true,
  },
  {
    key: 'MYSQL_USER',
    group: 'database',
    label: 'MySQL 用户（MYSQL_USER）',
    type: 'text',
    editable: true,
  },
  {
    key: 'MYSQL_PASSWORD',
    group: 'database',
    label: 'MySQL 密码（MYSQL_PASSWORD）',
    type: 'password',
    secret: true,
    editable: true,
    hint: '留空保持不变',
  },
  {
    key: 'MYSQL_DATABASE',
    group: 'database',
    label: 'MySQL 库名（MYSQL_DATABASE）',
    type: 'text',
    editable: true,
  },
  {
    key: 'MYSQL_POOL_LIMIT',
    group: 'database',
    label: 'MySQL 连接池大小（MYSQL_POOL_LIMIT）',
    type: 'number',
    editable: true,
  },
  {
    key: 'DB_BACKEND',
    group: 'database',
    label: '数据库后端（DB_BACKEND）',
    type: 'select',
    editable: true,
    options: ['', 'mysql', 'sqlite'],
    hint: '留空时：配置了 MYSQL_URL / MYSQL_HOST 使用 MySQL，否则 SQLite',
  },
  {
    key: 'PORT',
    group: 'server',
    label: '服务端口（PORT）',
    type: 'number',
    editable: true,
    hint: '默认取 package.json 的 config.port = 3856',
  },
  {
    key: 'HOST',
    group: 'server',
    label: '监听地址（HOST）',
    type: 'text',
    editable: true,
    hint: '默认 0.0.0.0',
  },
  {
    key: 'LOG_LEVEL',
    group: 'server',
    label: '日志级别（LOG_LEVEL）',
    type: 'select',
    editable: true,
    options: ['', 'debug', 'info', 'warn', 'error'],
  },
  {
    key: 'TRUST_PROXY',
    group: 'security',
    label: '反向代理信任（TRUST_PROXY）',
    type: 'text',
    editable: true,
    hint: 'false / true / 跳数 / IP 或 CIDR 列表（逗号分隔）',
  },
  {
    key: 'COOKIE_SECURE',
    group: 'security',
    label: '会话 Cookie Secure（COOKIE_SECURE）',
    type: 'select',
    editable: true,
    options: ['', 'true', 'false'],
    hint: '留空按请求协议自动判断',
  },
  {
    key: 'API_KEYS',
    group: 'security',
    label: '后台 / 代理 API Key（API_KEYS）',
    type: 'password',
    secret: true,
    editable: true,
    hint: '逗号分隔；留空保持不变',
  },
  {
    key: 'CORS_ORIGINS',
    group: 'security',
    label: '允许跨域来源（CORS_ORIGINS）',
    type: 'text',
    editable: true,
    hint: '逗号分隔；留空默认不允许跨域',
  },
  {
    key: 'PROXY_ALLOW_HOSTS',
    group: 'security',
    label: '代理白名单主机（PROXY_ALLOW_HOSTS）',
    type: 'text',
    editable: true,
    hint: '逗号分隔的完整域名',
  },
  {
    key: 'SITE_URL',
    group: 'server',
    label: '站点公开地址（SITE_URL）',
    type: 'text',
    editable: true,
    hint: 'sitemap / OpenGraph 的绝对地址，修改后需重新构建前端',
  },
  {
    key: 'is_initialized',
    group: 'status',
    label: '系统初始化标记（is_initialized）',
    type: 'text',
    editable: false,
    hint: '由初始化流程自动写入，不可在此修改',
  },
];

export function envExampleFileFor(envFile: string): string {
  return join(dirname(envFile), '.env.example');
}

function readTemplateKeys(exampleFile: string): Set<string> {
  const keys = new Set<string>();
  if (!existsSync(exampleFile)) return keys;
  try {
    for (const line of readFileSync(exampleFile, 'utf8').split(/\r?\n/)) {
      const parsed = parseEnvTemplateLine(line);
      if (parsed) keys.add(parsed.key);
    }
  } catch {
    // 模板不可读时返回空集合，由调用方回退显示全部字段
  }
  return keys;
}

/** 读取当前 `.env` 配置视图；密钥字段只返回「是否已配置」，不回显明文。 */
export function getEnvConfigView(
  envFile: string,
  envExampleFile?: string | null,
): EnvConfigView {
  const exampleFile = envExampleFile ?? envExampleFileFor(envFile);
  const exampleExists = existsSync(exampleFile);
  const envExists = existsSync(envFile);
  const templateKeys = exampleExists ? readTemplateKeys(exampleFile) : new Set<string>();
  const existing = readEnvFileValues(envFile);

  const fields: EnvFieldView[] = ENV_FIELDS.filter(
    (meta) => !exampleExists || templateKeys.has(meta.key),
  ).map((meta) => {
    const raw = existing[meta.key] ?? process.env[meta.key] ?? '';
    return {
      ...meta,
      value: meta.secret ? '' : raw,
      hasValue: raw !== '',
    };
  });

  return {
    envFileName: basename(envFile),
    exampleFileName: basename(exampleFile),
    envExists,
    exampleExists,
    initialized: existing.is_initialized === 'true',
    fields,
  };
}

function validateValue(meta: EnvFieldMeta, value: string): void {
  if (value === '') return;
  if (meta.key === 'PORT' || meta.key === 'MYSQL_PORT') {
    const port = Number(value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new EnvConfigValidationError(`${meta.label}必须是 1-65535 的整数`);
    }
  }
  if (meta.key === 'MYSQL_POOL_LIMIT') {
    const limit = Number(value);
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new EnvConfigValidationError(`${meta.label}必须是 1-1000 的整数`);
    }
  }
  if (meta.key === 'DB_BACKEND' && !['mysql', 'sqlite'].includes(value)) {
    throw new EnvConfigValidationError('DB_BACKEND 只能是 mysql 或 sqlite');
  }
  if (meta.key === 'LOG_LEVEL' && !['debug', 'info', 'warn', 'error'].includes(value)) {
    throw new EnvConfigValidationError('LOG_LEVEL 只能是 debug / info / warn / error');
  }
  if (meta.key === 'COOKIE_SECURE' && !['true', 'false'].includes(value)) {
    throw new EnvConfigValidationError('COOKIE_SECURE 只能是 true 或 false');
  }
  if (meta.key === 'MYSQL_URL' && !/^mysql:\/\//.test(value)) {
    throw new EnvConfigValidationError('MYSQL_URL 必须以 mysql:// 开头');
  }
  if (meta.key === 'SITE_URL') {
    try {
      const url = new URL(value);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('protocol');
      }
    } catch {
      throw new EnvConfigValidationError('SITE_URL 必须是 http:// 或 https:// 开头的完整地址');
    }
  }
}

/**
 * 校验环境配置输入并计算写入后的运行时环境（不落盘、不改 process.env）。
 * 供后台保存与初始化向导第一页（测试连接 + 写入 .env + 切换数据库）共用。
 */
export function prepareEnvConfigUpdate(
  envFile: string,
  envExampleFile: string | null | undefined,
  input: Record<string, string>,
  options: { clearSecrets?: boolean } = {},
): PreparedEnvUpdate {
  const exampleFile = envExampleFile ?? envExampleFileFor(envFile);
  const templateKeys = existsSync(exampleFile) ? readTemplateKeys(exampleFile) : new Set<string>();
  const allowed = new Map<string, EnvFieldMeta>();
  const dbKeys = new Set<string>(DB_ENV_KEYS);
  for (const meta of ENV_FIELDS) {
    if (!meta.editable) continue;
    if (templateKeys.size > 0 && !templateKeys.has(meta.key) && !dbKeys.has(meta.key)) {
      continue;
    }
    allowed.set(meta.key, meta);
  }

  const overrides: Record<string, string> = {};
  for (const [key, rawValue] of Object.entries(input)) {
    const meta = allowed.get(key);
    if (!meta) {
      throw new EnvConfigValidationError(`不支持修改配置项：${key}`);
    }
    if (/[\r\n]/.test(rawValue)) {
      throw new EnvConfigValidationError(`${meta.label}不能包含换行符`);
    }
    const value = rawValue.trim();
    if (value.length > 2000) {
      throw new EnvConfigValidationError(`${meta.label}过长（最多 2000 字符）`);
    }
    validateValue(meta, value);
    // 密钥留空：默认保持原有值不变；初始化向导切换数据库时允许显式清空旧密钥字段
    if (meta.secret && value === '' && !options.clearSecrets) continue;
    overrides[key] = value;
  }

  const existing = readEnvFileValues(envFile);
  const nextEnv: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(existing)) nextEnv[key] = value;
  for (const [key, value] of Object.entries(overrides)) {
    if (value === '') delete nextEnv[key];
    else nextEnv[key] = value;
  }

  return {
    overrides,
    nextEnv,
    resolvedBackend: shouldUseMysql(nextEnv) ? 'mysql' : 'sqlite',
  };
}

/** 将准备好的环境值应用到当前进程（写入/清除模板相关键）。 */
export function applyPreparedEnvToProcess(prepared: PreparedEnvUpdate): void {
  const managed = new Set<string>([
    ...ENV_FIELDS.map((field) => field.key),
    ...DB_ENV_KEYS,
    ...Object.keys(prepared.overrides),
  ]);
  for (const key of managed) {
    const value = prepared.nextEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

/** 按 `.env.example` 模板把准备好的配置写入 `.env`。 */
export function writePreparedEnvConfig(
  envFile: string,
  envExampleFile: string | null | undefined,
  prepared: PreparedEnvUpdate,
): { content: string; backupPath: string | null } {
  const exampleFile = envExampleFile ?? envExampleFileFor(envFile);
  const result = writeEnvFileFromTemplate({
    envFile,
    envExampleFile: exampleFile,
    overrides: prepared.overrides,
    runtimeEnv: prepared.nextEnv,
    backup: true,
  });
  return { content: result.content, backupPath: result.backupPath };
}

/** 判断本次环境配置更新是否会改变数据库目标（需要重连/切换后端）。 */
export function hasDatabaseConfigChanged(prepared: PreparedEnvUpdate): boolean {
  return DB_ENV_KEYS.some(
    (key) => (process.env[key] ?? '').trim() !== (prepared.nextEnv[key] ?? '').trim(),
  );
}

/**
 * 保存后台「环境配置」：
 * - 只允许修改 `.env.example` 模板中声明的可编辑键；
 * - 密钥类字段留空表示保持原值；
 * - 按 `.env.example` 模板重新生成 `.env`（保留模板注释与旧配置），并写入 `.env.bak` 备份。
 */
export function saveEnvConfigValues(
  envFile: string,
  envExampleFile: string | null | undefined,
  input: Record<string, string>,
): {
  changedKeys: string[];
  restartRequired: boolean;
  view: EnvConfigView;
} {
  const exampleFile = envExampleFile ?? envExampleFileFor(envFile);
  const before = readEnvFileValues(envFile);
  const prepared = prepareEnvConfigUpdate(envFile, exampleFile, input);
  if (Object.keys(prepared.overrides).length > 0) {
    writePreparedEnvConfig(envFile, exampleFile, prepared);
  }
  const after = readEnvFileValues(envFile);
  const changedKeys = Object.keys(prepared.overrides).filter(
    (key) => (before[key] ?? '') !== (after[key] ?? ''),
  );
  return {
    changedKeys,
    restartRequired: true,
    view: getEnvConfigView(envFile, exampleFile),
  };
}
