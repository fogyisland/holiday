'use client';

import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { AdminError, AdminLoading, AdminTable, Th, adminFetch } from '../adminUi';

interface SessionRow {
  id: string;
  userId: string;
  username: string | null;
  email: string | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

/**
 * 会话管理。
 *
 * 平台标配：能看到「现在有谁登录着」，并能**强制下线**。
 * 会话令牌在库里存的是哈希，这里也只展示哈希前缀（不泄露令牌本身）。
 */
export function SessionsTab() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const body = await adminFetch<{ sessions: SessionRow[] }>('/api/v1/admin/sessions');
      setSessions(body.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取会话列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(sessionId: string, label: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminFetch('/api/v1/admin/sessions/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      setNotice(`已强制 ${label} 下线`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '吊销会话失败');
    } finally {
      setBusy(false);
    }
  }

  async function revokeAll(userId: string, label: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminFetch('/api/v1/admin/sessions/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      setNotice(`已吊销 ${label} 的全部会话`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '吊销会话失败');
    } finally {
      setBusy(false);
    }
  }

  async function purgeExpired() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminFetch('/api/v1/admin/system/purge-sessions', { method: 'POST' });
      setNotice('已清理过期会话');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '清理过期会话失败');
    } finally {
      setBusy(false);
    }
  }

  const active = sessions.filter((s) => !s.expired);
  const expired = sessions.filter((s) => s.expired);

  return (
    <section className="rounded-lg border border-season-border bg-season-surface p-5">
      <h2 className="mb-1 text-lg font-bold">会话管理</h2>
      <p className="mb-4 text-xs text-gray-600">
        当前 {active.length} 个活跃会话。可强制单个会话下线，或吊销某个用户的全部会话。
        会话令牌在数据库里只存哈希，这里展示的也是哈希前缀。
      </p>

      <div className="mb-4">
        <button
          type="button"
          disabled={busy || expired.length === 0}
          onClick={() => void purgeExpired()}
          className={cn(
            'rounded border border-season-border bg-season-surface px-3 py-1.5 text-xs disabled:opacity-40',
            FOCUS_RING,
          )}
        >
          清理过期会话（{expired.length}）
        </button>
      </div>

      <AdminError message={error} />
      {notice && (
        <p className="mb-3 rounded border border-holiday-yi/40 bg-holiday-yi/10 p-3 text-sm text-holiday-yi">
          {notice}
        </p>
      )}

      {loading ? (
        <AdminLoading text="正在加载会话…" />
      ) : (
        <AdminTable minWidth="48rem">
          <thead className="text-xs text-gray-600">
            <tr>
              <Th>用户</Th>
              <Th>会话标识</Th>
              <Th>登录时间</Th>
              <Th>过期时间</Th>
              <Th>状态</Th>
              <Th>操作</Th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => {
              const label = s.username ?? s.userId;
              return (
                <tr key={s.id} className="border-t border-season-border">
                  <td className="py-2 pr-3">
                    <p className="text-sm font-medium">{label}</p>
                    {s.email && <p className="text-xs text-gray-600">{s.email}</p>}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">{s.id}</td>
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">{s.createdAt}</td>
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">{s.expiresAt}</td>
                  <td className="py-2 pr-3 text-xs">
                    {s.expired ? '已过期' : '活跃'}
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy || s.expired}
                        onClick={() => void revoke(s.id, label)}
                        className={cn(
                          'rounded border border-season-border bg-season-surface px-2 py-1 text-xs hover:border-holiday-legal hover:text-holiday-legal disabled:opacity-40',
                          FOCUS_RING,
                        )}
                      >
                        强制下线
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void revokeAll(s.userId, label)}
                        className={cn(
                          'rounded border border-season-border bg-season-surface px-2 py-1 text-xs hover:border-holiday-legal hover:text-holiday-legal disabled:opacity-40',
                          FOCUS_RING,
                        )}
                      >
                        吊销其全部
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {sessions.length === 0 && (
              <tr>
                <td colSpan={6} className="py-3 text-sm text-gray-600">
                  当前没有会话。
                </td>
              </tr>
            )}
          </tbody>
        </AdminTable>
      )}
    </section>
  );
}
