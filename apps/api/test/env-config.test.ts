import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  readEnvFileValue,
  readEnvFileValues,
  renderEnvFromExample,
  writeEnvFileFromTemplate,
} from '../src/lib/envFile.js';
import { createInitState } from '../src/lib/initState.js';
import { buildServer } from '../src/server.js';

const EXAMPLE_TEMPLATE = [
  '# 节假日站点环境配置模板',
  '# 数据库',
  '# MYSQL_URL=mysql://root:password@127.0.0.1:3306/holiday',
  '# DB_BACKEND=mysql',
  '# PORT=3856',
  '# SITE_URL=https://example.com',
  '# API_KEYS=change-me',
  '# is_initialized=true',
  '',
].join('\n');

function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

describe('renderEnvFromExample / writeEnvFileFromTemplate', () => {
  it('按 .env.example 模板生成内容，保留注释并激活有值的项', () => {
    const content = renderEnvFromExample(EXAMPLE_TEMPLATE, {
      MYSQL_URL: 'mysql://root:secret@127.0.0.1:3306/holiday',
      DB_BACKEND: 'mysql',
      PORT: '3856',
      SITE_URL: 'https://holiday.example',
      is_initialized: 'true',
    });
    expect(content).toContain('# 节假日站点环境配置模板');
    expect(content).toContain('MYSQL_URL=mysql://root:secret@127.0.0.1:3306/holiday');
    expect(content).toContain('DB_BACKEND=mysql');
    expect(content).toContain('PORT=3856');
    expect(content).toContain('SITE_URL=https://holiday.example');
    expect(content).toContain('# API_KEYS=change-me');
    expect(content).toContain('is_initialized=true');
    expect(content).not.toContain('# DB_BACKEND=mysql');
  });

  it('空值保持模板注释，不误激活占位值', () => {
    const content = renderEnvFromExample(EXAMPLE_TEMPLATE, {
      DB_BACKEND: '',
      PORT: '',
    });
    expect(content).toContain('# DB_BACKEND=mysql');
    expect(content).not.toContain('\nDB_BACKEND=');
    expect(content).not.toContain('\nPORT=');
  });

  it('写入模板时合并现有配置与模板外的自定义键，并生成 .env.bak 备份', () => {
    const dir = makeTempDir('envfile-');
    try {
      const envFile = join(dir, '.env');
      const exampleFile = join(dir, '.env.example');
      writeFileSync(exampleFile, EXAMPLE_TEMPLATE);
      writeFileSync(envFile, 'DB_BACKEND=sqlite\nCUSTOM_KEY=keep-me\n');
      const result = writeEnvFileFromTemplate({
        envFile,
        envExampleFile: exampleFile,
        overrides: { PORT: '3856', DB_BACKEND: 'mysql' },
        runtimeEnv: {},
      });
      expect(result.backupPath).toBe(`${envFile}.bak`);
      expect(existsSync(`${envFile}.bak`)).toBe(true);
      expect(readFileSync(`${envFile}.bak`, 'utf8')).toContain('DB_BACKEND=sqlite');
      const content = readFileSync(envFile, 'utf8');
      expect(content).toContain('DB_BACKEND=mysql');
      expect(content).toContain('PORT=3856');
      expect(content).toContain('# 节假日站点环境配置模板');
      expect(content).toContain('CUSTOM_KEY=keep-me');
      expect(readEnvFileValue(envFile, 'CUSTOM_KEY')).toBe('keep-me');
      expect(readEnvFileValue(envFile, 'MYSQL_URL')).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('初始化完成时按 .env.example 生成 .env', () => {
  it('markInitialized 使用模板生成完整 .env 并保留数据库配置', async () => {
    const dir = makeTempDir('init-env-');
    try {
      const envFile = join(dir, '.env');
      const exampleFile = join(dir, '.env.example');
      writeFileSync(exampleFile, EXAMPLE_TEMPLATE);
      writeFileSync(envFile, 'DB_BACKEND=sqlite\n');
      const state = createInitState({
        envFile,
        envExampleFile: exampleFile,
        isDatabaseInitialized: async () => false,
      });
      state.markInitialized();
      const content = readFileSync(envFile, 'utf8');
      expect(content).toContain('# 节假日站点环境配置模板');
      expect(content).toContain('DB_BACKEND=sqlite');
      expect(content).toContain('is_initialized=true');
      expect(readEnvFileValues(envFile).is_initialized).toBe('true');
      expect(existsSync(`${envFile}.bak`)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('后台环境配置接口（/api/v1/admin/env-config）', () => {
  it('读取模板字段、脱敏密钥；保存时按 .env.example 写入 .env 并备份', async () => {
    const dir = makeTempDir('env-api-');
    const envFile = join(dir, '.env');
    const exampleFile = join(dir, '.env.example');
    writeFileSync(exampleFile, EXAMPLE_TEMPLATE);
    writeFileSync(envFile, 'DB_BACKEND=sqlite\n');
    const app = await buildServer(join(dir, 'env.db'), {
      apiKeys: [{ key: 'admin-test-key' }],
      useSqlite: true,
      envFile,
      envExampleFile: exampleFile,
    });
    const auth = { 'x-api-key': 'admin-test-key' };
    try {
      const before = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/env-config',
        headers: auth,
      });
      expect(before.statusCode).toBe(200);
      const beforeFields = before.json().data.fields as Array<{
        key: string;
        value: string;
        hasValue: boolean;
        secret?: boolean;
      }>;
      expect(beforeFields.some((f) => f.key === 'PORT')).toBe(true);
      expect(beforeFields.some((f) => f.key === 'DB_BACKEND')).toBe(true);

      const saved = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/env-config',
        headers: auth,
        payload: {
          values: {
            DB_BACKEND: 'mysql',
            PORT: '3856',
            SITE_URL: 'https://holiday.example',
            API_KEYS: 'secret-value-1',
            MYSQL_URL: 'mysql://root:pass@127.0.0.1:3306/holiday',
          },
        },
      });
      expect(saved.statusCode).toBe(200);
      const savedBody = saved.json().data as {
        changedKeys: string[];
        restartRequired: boolean;
        view: { fields: Array<{ key: string; value: string; hasValue: boolean; secret?: boolean }> };
      };
      expect(savedBody.restartRequired).toBe(true);
      expect(savedBody.changedKeys).toEqual(
        expect.arrayContaining(['DB_BACKEND', 'PORT', 'SITE_URL', 'API_KEYS', 'MYSQL_URL']),
      );
      const content = readFileSync(envFile, 'utf8');
      expect(content).toContain('# 节假日站点环境配置模板');
      expect(content).toContain('DB_BACKEND=mysql');
      expect(content).toContain('PORT=3856');
      expect(content).toContain('SITE_URL=https://holiday.example');
      expect(content).toContain('API_KEYS=secret-value-1');
      expect(content).toContain('MYSQL_URL=mysql://root:pass@127.0.0.1:3306/holiday');
      expect(existsSync(`${envFile}.bak`)).toBe(true);

      // 密钥不回显，只返回 hasValue
      const apiKeyField = savedBody.view.fields.find((f) => f.key === 'API_KEYS');
      expect(apiKeyField?.value).toBe('');
      expect(apiKeyField?.hasValue).toBe(true);
      expect(JSON.stringify(savedBody)).not.toContain('secret-value-1');

      // 密钥留空不覆盖原值
      const keepSecret = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/env-config',
        headers: auth,
        payload: { values: { API_KEYS: '', PORT: '3857' } },
      });
      expect(keepSecret.statusCode).toBe(200);
      const after = readEnvFileValues(envFile);
      expect(after.API_KEYS).toBe('secret-value-1');
      expect(after.PORT).toBe('3857');

      // 非法键与非法值被拒绝
      const badKey = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/env-config',
        headers: auth,
        payload: { values: { NOT_ALLOWED: 'x' } },
      });
      expect(badKey.statusCode).toBe(400);
      const badPort = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/env-config',
        headers: auth,
        payload: { values: { PORT: 'not-a-port' } },
      });
      expect(badPort.statusCode).toBe(400);
      const badUrl = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/env-config',
        headers: auth,
        payload: { values: { SITE_URL: 'javascript:alert(1)' } },
      });
      expect(badUrl.statusCode).toBe(400);
    } finally {
      await app.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
