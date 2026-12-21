import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { DataStore } from '@holiday/db';
import { buildServer, parseTrustProxy } from '../src/server.js';
import { readEnvFileValue, writeEnvFileValue } from '../src/lib/initState.js';

/**
 * 第 4 批：运维能力（改密码 / 吊销会话 / `.env` 原子写 / 反代配置）。
 */

describe('.env 读写', () => {
  const dirs: string[] = [];
  afterEach(() => {
    while (dirs.length) {
      const dir = dirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });
  const tempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'envtest-'));
    dirs.push(dir);
    return dir;
  };

  it('支持 export 前缀、行内注释与引号', () => {
    const file = join(tempDir(), '.env');
    writeFileSync(
      file,
      [
        '# 注释',
        'export DB_BACKEND=mysql',
        'KEY_WITH_COMMENT=true # 这是注释',
        'QUOTED="  保留空格  "',
        "SINGLE='原样 # 保留'",
        'PLAIN=value',
      ].join('\n'),
    );
    expect(readEnvFileValue(file, 'DB_BACKEND')).toBe('mysql');
    expect(readEnvFileValue(file, 'KEY_WITH_COMMENT')).toBe('true');
    expect(readEnvFileValue(file, 'QUOTED')).toBe('  保留空格  ');
    expect(readEnvFileValue(file, 'SINGLE')).toBe('原样 # 保留');
    expect(readEnvFileValue(file, 'PLAIN')).toBe('value');
  });

  it('重复键取最后一个（与 dotenv 语义一致）', () => {
    const file = join(tempDir(), '.env');
    writeFileSync(file, 'is_initialized=false\nis_initialized=true\n');
    expect(readEnvFileValue(file, 'is_initialized')).toBe('true');
  });

  it('写入不会破坏其它行，也不会截断文件', () => {
    const file = join(tempDir(), '.env');
    writeFileSync(file, 'MYSQL_URL=mysql://x\nDB_BACKEND=mysql\n');
    writeEnvFileValue(file, 'is_initialized', 'true');
    const content = readFileSync(file, 'utf8');
    expect(content).toContain('MYSQL_URL=mysql://x');
    expect(content).toContain('DB_BACKEND=mysql');
    expect(content).toContain('is_initialized=true');
    // 没有残留的临时文件
    expect(readFileSync(file, 'utf8')).not.toContain('.tmp-');
  });

  it('新建的 .env 权限是 0600（里面可能有数据库密码）', () => {
    const file = join(tempDir(), '.env');
    writeEnvFileValue(file, 'is_initialized', 'true');
    // Windows 上权限位不生效，只在 POSIX 上断言
    if (process.platform !== 'win32') {
      expect(statSync(file).mode & 0o777).toBe(0o600);
    }
    expect(readEnvFileValue(file, 'is_initialized')).toBe('true');
  });

  it('已存在的 export 行会被就地更新，而不是追加重复键', () => {
    const file = join(tempDir(), '.env');
    writeFileSync(file, 'export is_initialized=false\nDB_BACKEND=mysql\n');
    writeEnvFileValue(file, 'is_initialized', 'true');
    const content = readFileSync(file, 'utf8');
    expect((content.match(/is_initialized/g) || []).length).toBe(1);
    expect(content).toContain('is_initialized=true');
  });
});

describe('TRUST_PROXY 解析', () => {
  it('默认不信任任何反代', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
  });

  it('true 表示全信，数字表示信任前 N 跳', () => {
    expect(parseTrustProxy('true')).toBe(true);
    const one = parseTrustProxy('1');
    expect(typeof one).toBe('function');
    expect((one as (a: string, hop: number) => boolean)('1.1.1.1', 0)).toBe(true);
    expect((one as (a: string, hop: number) => boolean)('1.1.1.1', 1)).toBe(false);
  });

  it('IP 列表按逗号拆开', () => {
    expect(parseTrustProxy('127.0.0.1, 10.0.0.0/8')).toEqual(['127.0.0.1', '10.0.0.0/8']);
  });
});

describe('改密码与吊销会话', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let db: DataStore;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pwd-'));
    app = await buildServer(join(dir, 'test.db'), { useSqlite: true });
    db = (app as unknown as { db: DataStore }).db;
  });

  async function initAdmin(): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/system/init',
      payload: {
        username: 'admin',
        email: 'admin@example.com',
        password: 'adminpass1',
      },
    });
    expect(res.statusCode).toBe(201);
    const cookie = res.headers['set-cookie'];
    const raw = Array.isArray(cookie) ? cookie[0] : String(cookie);
    return raw.split(';')[0];
  }

  it('用户改自己的密码后，旧会话全部失效', async () => {
    const cookie = await initAdmin();

    const before = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie },
    });
    expect(before.statusCode).toBe(200);

    const changed = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/password',
      headers: { cookie },
      payload: { currentPassword: 'adminpass1', newPassword: 'newadmin123' },
    });
    expect(changed.statusCode).toBe(200);

    // 旧会话应当立刻失效
    const after = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie },
    });
    expect(after.statusCode).toBe(401);

    // 新密码可以登录，旧密码不行
    const oldLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'adminpass1' },
    });
    expect(oldLogin.statusCode).toBe(401);

    const newLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'newadmin123' },
    });
    expect(newLogin.statusCode).toBe(200);
  });

  it('改密码必须校验当前密码', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'newadmin123' },
    });
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/password',
      headers: { cookie },
      payload: { currentPassword: 'wrong', newPassword: 'anotherpass1' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('管理员可以重置用户密码并吊销其会话', async () => {
    // 建一个普通用户并登录
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { username: 'bob', email: 'bob@example.com', password: 'bobpass123' },
    });
    const bobLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'bob', password: 'bobpass123' },
    });
    const bobCookie = String(bobLogin.headers['set-cookie']).split(';')[0];
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: bobCookie } })).statusCode,
    ).toBe(200);

    // 管理员登录
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'admin', password: 'newadmin123' },
    });
    const adminCookie = String(adminLogin.headers['set-cookie']).split(';')[0];

    const bob = await db.getUserByLogin('bob');
    expect(bob).not.toBeNull();

    const reset = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${bob!.id}/password`,
      headers: { cookie: adminCookie },
      payload: { newPassword: 'resetpass123' },
    });
    expect(reset.statusCode).toBe(200);

    // bob 的会话应当失效
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: bobCookie } })).statusCode,
    ).toBe(401);

    // 用新密码能登录
    const relogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'bob', password: 'resetpass123' },
    });
    expect(relogin.statusCode).toBe(200);
  });

  it('会话令牌在数据库里存的是哈希，不是明文', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { login: 'bob', password: 'resetpass123' },
    });
    const setCookie = String(login.headers['set-cookie']);
    const token = decodeURIComponent(setCookie.split(';')[0].split('=')[1]);
    expect(token.length).toBeGreaterThan(20);

    // 数据库里不应出现明文令牌
    const row = await db.getSession(token);
    expect(row).not.toBeNull();
    expect(row!.token).not.toBe(token);
    expect(row!.token).toMatch(/^[0-9a-f]{64}$/);
  });
});
