'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicUser } from '@holiday/shared';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { AdminError, AdminLoading, AdminTable, Pagination, Th, adminFetch } from '../adminUi';

const PAGE_SIZE = 20;

const INPUT_CLASS = cn(
  'rounded border border-season-border bg-season-surface px-2.5 py-1.5 text-sm text-season-text',
  FOCUS_RING,
);

/**
 * 用户管理。
 *
 * 平台标配的「用户管理」要能做的四件事，这里都能做：
 * 1. **找得到人**——按用户名/邮箱搜索、按角色与状态筛选（服务端筛选 + 分页）；
 * 2. **管得住人**——启用/禁用、设为管理员/普通用户；
 * 3. **换得了密码**——管理员重置密码（没有这个，密码泄露只能进数据库改）；
 * 4. **收得回会话**——强制某个用户下线（发现被盗时用）。
 */
export function UsersTab() {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);

  const [users, setUsers] = useState<PublicUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<PublicUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (role) params.set('role', role);
      if (status) params.set('status', status);
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(page * PAGE_SIZE));
      const body = await adminFetch<{ users: PublicUser[]; total: number }>(
        `/api/v1/admin/users?${params.toString()}`,
      );
      setUsers(body.users);
      setTotal(body.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取用户列表失败');
    } finally {
      setLoading(false);
    }
  }, [search, role, status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  async function mutate(fn: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await fn());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }

  const toggleStatus = (u: PublicUser) =>
    mutate(async () => {
      const next = u.status === 'active' ? 'disabled' : 'active';
      await adminFetch(`/api/v1/admin/users/${u.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      return `用户 ${u.username} 已${next === 'active' ? '启用' : '禁用'}`;
    });

  const toggleRole = (u: PublicUser) =>
    mutate(async () => {
      const next = u.role === 'admin' ? 'user' : 'admin';
      await adminFetch(`/api/v1/admin/users/${u.id}/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: next }),
      });
      return `用户 ${u.username} 的角色已变更为 ${next === 'admin' ? '管理员' : '普通用户'}`;
    });

  const revokeSessions = (u: PublicUser) =>
    mutate(async () => {
      await adminFetch(`/api/v1/admin/users/${u.id}/sessions/revoke`, { method: 'POST' });
      return `已强制 ${u.username} 下线（其全部会话已吊销）`;
    });

  const submitReset = () =>
    mutate(async () => {
      if (!resetTarget) return '';
      await adminFetch(`/api/v1/admin/users/${resetTarget.id}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      });
      const name = resetTarget.username;
      setResetTarget(null);
      setNewPassword('');
      return `已重置 ${name} 的密码，其全部会话已吊销`;
    });

  return (
    <section className="rounded-lg border border-season-border bg-season-surface p-5">
      <h2 className="mb-1 text-lg font-bold">用户管理</h2>
      <p className="mb-4 text-xs text-gray-600">
        搜索、筛选、启用禁用、角色调整、重置密码与强制下线。
      </p>

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(0);
            setSearch(q.trim());
          }}
        >
          <label className="text-xs">
            <span className="mb-1 block text-gray-600">搜索用户名 / 邮箱</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="关键词"
              className={cn(INPUT_CLASS, 'w-52')}
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block text-gray-600">角色</span>
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(0);
              }}
              className={INPUT_CLASS}
            >
              <option value="">全部</option>
              <option value="admin">管理员</option>
              <option value="user">普通用户</option>
            </select>
          </label>
          <label className="text-xs">
            <span className="mb-1 block text-gray-600">状态</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
              className={INPUT_CLASS}
            >
              <option value="">全部</option>
              <option value="active">正常</option>
              <option value="disabled">已禁用</option>
            </select>
          </label>
          <button
            type="submit"
            className={cn(
              'rounded bg-holiday-legal px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            搜索
          </button>
          {(search || role || status) && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                setSearch('');
                setRole('');
                setStatus('');
                setPage(0);
              }}
              className={cn(
                'rounded border border-season-border bg-season-surface px-3 py-1.5 text-xs',
                FOCUS_RING,
              )}
            >
              清除筛选
            </button>
          )}
        </form>
      </div>

      <AdminError message={error} />
      {notice && (
        <p className="mb-3 rounded border border-holiday-yi/40 bg-holiday-yi/10 p-3 text-sm text-holiday-yi">
          {notice}
        </p>
      )}

      {loading ? (
        <AdminLoading text="正在加载用户列表…" />
      ) : (
        <>
          <AdminTable minWidth="56rem">
            <thead className="text-xs text-gray-600">
              <tr>
                <Th>用户名</Th>
                <Th>邮箱</Th>
                <Th>角色</Th>
                <Th>状态</Th>
                <Th>注册时间</Th>
                <Th>最近登录</Th>
                <Th>操作</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-season-border">
                  <td className="py-2 pr-3 font-medium">{u.username}</td>
                  <td className="py-2 pr-3 text-xs">{u.email}</td>
                  <td className="py-2 pr-3 text-xs">
                    {u.role === 'admin' ? '管理员' : '普通用户'}
                  </td>
                  <td className="py-2 pr-3 text-xs">
                    {u.status === 'active' ? '正常' : '已禁用'}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">{u.createdAt}</td>
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">{u.lastLoginAt || '—'}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleRole(u)}
                        className={cn(
                          'rounded border border-season-border bg-season-surface px-2 py-1 text-xs hover:border-season-accent disabled:opacity-40',
                          FOCUS_RING,
                        )}
                      >
                        {u.role === 'admin' ? '设为普通' : '设为管理'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleStatus(u)}
                        className={cn(
                          'rounded border border-season-border bg-season-surface px-2 py-1 text-xs hover:border-holiday-legal hover:text-holiday-legal disabled:opacity-40',
                          FOCUS_RING,
                        )}
                      >
                        {u.status === 'active' ? '禁用' : '启用'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setResetTarget(u);
                          setNewPassword('');
                        }}
                        className={cn(
                          'rounded border border-season-border bg-season-surface px-2 py-1 text-xs hover:border-holiday-legal hover:text-holiday-legal disabled:opacity-40',
                          FOCUS_RING,
                        )}
                      >
                        重置密码
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void revokeSessions(u)}
                        className={cn(
                          'rounded border border-season-border bg-season-surface px-2 py-1 text-xs hover:border-holiday-legal hover:text-holiday-legal disabled:opacity-40',
                          FOCUS_RING,
                        )}
                      >
                        强制下线
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-3 text-sm text-gray-600">
                    没有匹配的用户。
                  </td>
                </tr>
              )}
            </tbody>
          </AdminTable>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </>
      )}

      {resetTarget && (
        <div className="mt-4 rounded-lg border border-holiday-legal/40 bg-holiday-legal/5 p-4">
          <p className="text-sm font-semibold">
            重置「{resetTarget.username}」的密码
          </p>
          <p className="mt-1 text-xs text-gray-700">
            新密码至少 8 位。保存后该用户的全部会话会被吊销，需要用新密码重新登录。
          </p>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submitReset();
            }}
          >
            <label className="text-xs">
              <span className="mb-1 block text-gray-600">新密码</span>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={cn(INPUT_CLASS, 'w-56')}
                placeholder="至少 8 位"
              />
            </label>
            <button
              type="submit"
              disabled={busy || newPassword.length < 8}
              className={cn(
                'rounded bg-holiday-legal px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40',
                FOCUS_RING,
              )}
            >
              确认重置
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setNewPassword('');
              }}
              className={cn(
                'rounded border border-season-border bg-season-surface px-3 py-1.5 text-xs',
                FOCUS_RING,
              )}
            >
              取消
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
