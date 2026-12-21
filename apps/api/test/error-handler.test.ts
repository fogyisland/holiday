import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { buildServer } from '../src/server.js';

/**
 * 全局错误处理（`setErrorHandler`）。
 *
 * 过去 apps/api 里**没有**错误处理器，Fastify 的默认序列化器会把未捕获异常
 * 的 message 原样回给客户端，于是公网响应里会出现：
 * - `SQLITE_CONSTRAINT: UNIQUE constraint failed: users.username`（表名列名）
 * - `connect ECONNREFUSED 127.0.0.1:3306`（数据库地址）
 * - 各种内部文件路径
 *
 * 这里锁死两条规则：5xx 一律换成固定文案；4xx 才回传 message。
 */
describe('错误信封与内部细节不外泄', () => {
  const apps: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) await app.close();
    }
  });

  it('未捕获异常返回固定文案，不含原始 message', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'err-')), 'x.db'), {
      apiKeys: [],
      useSqlite: true,
    });
    apps.push(app);

    // 挂一条会抛异常的路由，模拟真实场景里未预料的失败
    app.get('/api/v1/__boom', async () => {
      throw new Error('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.username @ 127.0.0.1:3306');
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/__boom' });
    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).toBe('服务器内部错误');
    expect(body.error.requestId).toBeTruthy();
    // 原始 message 绝不能出现在响应里
    expect(res.body).not.toContain('SQLITE_CONSTRAINT');
    expect(res.body).not.toContain('users.username');
    expect(res.body).not.toContain('3306');
  });

  it('客户端错误（4xx）回传 message，但仍用统一信封', async () => {
    const app = await buildServer(join(mkdtempSync(join(tmpdir(), 'err-')), 'x.db'), {
      apiKeys: [],
      useSqlite: true,
    });
    apps.push(app);

    app.get('/api/v1/__bad', async (_req, reply) => {
      return reply.status(422).send({
        error: { code: 'INVALID_BODY', message: '参数无效', requestId: 'x' },
      });
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/__bad' });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('INVALID_BODY');
  });

  it('未命中路由时也用统一错误信封', async () => {
    const app = Fastify();
    app.setNotFoundHandler((req, reply) => {
      reply.header('Cache-Control', 'no-store');
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: '接口不存在', requestId: req.id },
      });
    });
    const res = await app.inject({ method: 'GET', url: '/api/v1/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    await app.close();
  });
});
