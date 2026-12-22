import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock }),
}));

import { SystemInitForm } from '../src/components/admin/SystemInitForm';

const MYSQL_VIEW = {
  host: '127.0.0.1',
  port: 3306,
  database: 'holiday_verify',
  user: 'root',
  poolLimit: 10,
  hasPassword: true,
  configured: true,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

describe('SystemInitForm 四页向导', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    refreshMock.mockReset();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url === '/api/v1/system/status') {
          return jsonResponse({ data: { initialized: false } });
        }
        if (url === '/api/v1/system/init-env' && method === 'GET') {
          return jsonResponse({
            data: {
              backend: 'mysql',
              mysql: MYSQL_VIEW,
              envFileName: '.env',
              envExists: true,
              exampleExists: true,
            },
          });
        }
        if (url === '/api/v1/system/init-env' && method === 'PUT') {
          return jsonResponse({
            data: { backend: 'mysql', mysql: MYSQL_VIEW, message: '已写入 .env' },
          });
        }
        if (url === '/api/v1/system/init' && method === 'POST') {
          return jsonResponse({
            data: {
              user: {
                id: 'u1',
                username: 'admin',
                email: 'admin@example.com',
                role: 'admin',
                status: 'active',
                createdAt: '2026-12-22T00:00:00.000Z',
                lastLoginAt: null,
              },
              seed: {
                years: [2026],
                days: 365,
                almanac: 365,
                horoscope: 4380,
                zodiacSigns: 12,
                holidaysMeta: 14,
                pensionBases: 31,
                skippedYears: [],
              },
            },
          });
        }
        return jsonResponse({ error: { message: 'unexpected request' } }, 500);
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('四页流程完成后自动跳转到默认首页', async () => {
    render(<SystemInitForm />);
    expect(
      await screen.findByRole('heading', { name: /连接数据库并验证/ }),
    ).toBeTruthy();
    expect(screen.getByRole('list', { name: '初始化步骤' })).toBeTruthy();

    // 第 1 页：预填了 MySQL 配置，密码留空复用已配置密码
    fireEvent.click(screen.getByRole('button', { name: /验证连接并写入 \.env，下一步/ }));
    expect(await screen.findByRole('heading', { name: /创建管理员账户/ })).toBeTruthy();

    // 第 2 页：填写管理员
    fireEvent.change(screen.getByLabelText('管理员邮箱'), {
      target: { value: 'admin@example.com' },
    });
    fireEvent.change(screen.getByLabelText('管理员密码'), {
      target: { value: 'adminpass123' },
    });
    fireEvent.change(screen.getByLabelText('确认密码'), {
      target: { value: 'adminpass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(await screen.findByRole('heading', { name: /设置网站名称/ })).toBeTruthy();

    // 第 3 页：网站名称
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(await screen.findByRole('heading', { name: /执行完整初始化/ })).toBeTruthy();

    // 第 4 页：开始初始化
    fireEvent.click(screen.getByRole('button', { name: '开始初始化' }));
    expect(await screen.findByRole('heading', { name: '初始化完成' })).toBeTruthy();

    // 1.5 秒后自动跳转到默认首页
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'), { timeout: 3000 });
    expect(refreshMock).toHaveBeenCalled();
  });
});
