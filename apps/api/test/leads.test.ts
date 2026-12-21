import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServer } from '../src/server.js';
import { openDatabase } from '@holiday/db';

describe('商务咨询线索', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;
  let dbPath: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leads-'));
    dbPath = join(dir, 'test.db');
    app = await buildServer(dbPath);
  });

  it('合法提交返回 201 并落库', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: {
        name: '张三',
        email: 'zhangsan@example.com',
        company: '示例科技',
        message: '想把节假日接口接进排班系统，请给个 Key。',
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data.received).toBe(true);

    const db = openDatabase(dbPath);
    const leads = db.listLeads(10);
    expect(leads).toHaveLength(1);
    expect(leads[0]?.email).toBe('zhangsan@example.com');
    expect(leads[0]?.status).toBe('new');
    db.close();
  });

  it('邮箱格式错误返回 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: { name: '李四', email: 'not-an-email', message: '需要报价' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_BODY');
  });

  it('缺少必填字段返回 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: { name: '王五' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('蜜罐字段被填写时不落库', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: {
        name: '机器人',
        email: 'bot@example.com',
        message: '批量推广内容',
        website: 'http://spam.example.com',
      },
    });
    // 对机器人表现得像成功，但什么都不存。
    expect(res.statusCode).toBe(202);
    expect(res.json().data.received).toBe(true);
    expect(res.json().data.id).toBeNull();

    const db = openDatabase(dbPath);
    const leads = db.listLeads(10);
    expect(leads.every((l) => l.email !== 'bot@example.com')).toBe(true);
    db.close();
  });

  it('响应带 no-store，不被中间层缓存', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: {
        name: '赵六',
        email: 'zhaoliu@example.com',
        message: '咨询私有化部署',
      },
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
