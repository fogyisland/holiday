'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type {
  ApiTokenInfo,
  PublicUser,
  TokenApplication,
  TokenKind,
  UserRecordKind,
  UserSavedRecord,
} from '@holiday/shared';

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  pending: { text: '待审批', className: 'bg-holiday-rest/15 text-holiday-rest' },
  approved: { text: '已通过', className: 'bg-holiday-yi/10 text-holiday-yi' },
  rejected: { text: '已驳回', className: 'bg-holiday-legal/10 text-holiday-legal' },
  revoked: { text: '已吊销', className: 'bg-gray-200 text-gray-700' },
  active: { text: '有效', className: 'bg-holiday-yi/10 text-holiday-yi' },
};

const KIND_LABEL: Record<TokenKind, string> = {
  api: 'API Token',
  mcp: 'MCP Token',
  both: 'API + MCP 通用',
};

const RECORD_KIND_LABEL: Record<UserRecordKind, string> = {
  pay: '薪酬计算',
  pension: '退休金测算',
  schedule: '人事排班',
  timetable: '排课系统',
  subjects: '选科推荐',
};

export function UserDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<TokenApplication[]>([]);
  const [tokens, setTokens] = useState<ApiTokenInfo[]>([]);
  const [records, setRecords] = useState<UserSavedRecord[]>([]);

  const [kind, setKind] = useState<TokenKind>('both');
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [requestedRateLimit, setRequestedRateLimit] = useState(600);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (meRes.status === 401) {
        setUser(null);
        return;
      }
      const meBody = (await meRes.json()) as { data?: { user?: PublicUser } };
      if (!meBody.data?.user) {
        setUser(null);
        return;
      }
      setUser(meBody.data.user);

      const [appsRes, tokensRes, recordsRes] = await Promise.all([
        fetch('/api/v1/me/applications', { cache: 'no-store' }),
        fetch('/api/v1/me/tokens', { cache: 'no-store' }),
        fetch('/api/v1/me/records', { cache: 'no-store' }),
      ]);
      const appsBody = (await appsRes.json().catch(() => null)) as {
        data?: { applications?: TokenApplication[] };
      } | null;
      const tokensBody = (await tokensRes.json().catch(() => null)) as {
        data?: { tokens?: ApiTokenInfo[] };
      } | null;
      const recordsBody = (await recordsRes.json().catch(() => null)) as {
        data?: { records?: UserSavedRecord[] };
      } | null;
      setApplications(appsBody?.data?.applications ?? []);
      setTokens(tokensBody?.data?.tokens ?? []);
      setRecords(recordsBody?.data?.records ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function submitApplication(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/v1/me/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, name, purpose, requestedRateLimit }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        throw new Error(body?.error?.message ?? `提交失败（${res.status}）`);
      }
      setName('');
      setPurpose('');
      setMessage('申请已提交，请等待管理员在后台审批。');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败');
    } finally {
      setBusy(false);
    }
  }

  async function revokeToken(id: string) {
    setError(null);
    const res = await fetch(`/api/v1/me/tokens/${id}/revoke`, { method: 'POST' });
    if (!res.ok) {
      setError('吊销失败，请稍后重试');
      return;
    }
    setMessage('Token 已吊销');
    await loadAll();
  }

  async function deleteRecord(id: string) {
    setError(null);
    const res = await fetch(`/api/v1/me/records/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      setError('删除记录失败，请稍后重试');
      return;
    }
    setMessage('已删除保存的记录');
    await loadAll();
  }

  async function logout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    setUser(null);
    router.push('/');
    router.refresh();
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-6 text-sm text-gray-600">
        正在读取账号信息…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="text-lg font-bold">请先登录</h2>
        <p className="mt-2 text-sm text-gray-700">
          公共万年历、节假日、黄历、星座等工具仍可匿名访问；
          申请 MCP 与 API Token、查看审批进度与管理个人密钥需要注册并登录账号。
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/login"
            className={cn(
              'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            前往登录
          </Link>
          <Link
            href="/register"
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            注册新账号
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 账号概览 */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-season-border bg-season-surface p-5">
        <div>
          <p className="text-lg font-bold">
            {user.username}{' '}
            <span className="ml-1 rounded bg-season-bg px-2 py-0.5 text-xs font-normal text-gray-700">
              {user.role === 'admin' ? '管理员' : '注册用户'}
            </span>
          </p>
          <p className="mt-1 text-sm text-gray-600">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/contact"
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent hover:text-holiday-legal',
              FOCUS_RING,
            )}
          >
            获取 API Key
          </Link>
          {user.role === 'admin' && (
            <Link
              href="/admin"
              className={cn(
                'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
                FOCUS_RING,
              )}
            >
              进入后台管理
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            退出登录
          </button>
        </div>
      </section>

      {message && (
        <p className="rounded border border-holiday-yi/40 bg-holiday-yi/10 p-3 text-sm text-holiday-yi">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
          {error}
        </p>
      )}

      {/* 提交申请 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="text-lg font-bold">申请 MCP / API Token</h2>
        <p className="mt-1 text-sm text-gray-600">
          提交后由管理员在后台审批；通过后签发对应权限的 Token（用于提高限流或通过 MCP 门禁）。
        </p>
        <form onSubmit={submitApplication} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">申请类型</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as TokenKind)}
                className={INPUT_CLASS}
              >
                <option value="both">API + MCP 通用</option>
                <option value="mcp">仅 MCP</option>
                <option value="api">仅 REST API</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">应用名称</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
                placeholder="如：考勤排班助手"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">期望限流（次/分钟）</span>
              <input
                type="number"
                min={60}
                max={6000}
                value={requestedRateLimit}
                onChange={(e) => setRequestedRateLimit(Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">使用说明</span>
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className={INPUT_CLASS}
              placeholder="请简要说明使用场景、调用频率与接入方式"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className={cn(
              'rounded bg-holiday-legal px-5 py-2 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
              FOCUS_RING,
            )}
          >
            {busy ? '提交中…' : '提交审批申请'}
          </button>
        </form>
      </section>

      {/* 申请记录 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="mb-3 text-lg font-bold">我的申请记录</h2>
        {applications.length === 0 ? (
          <p className="text-sm text-gray-600">暂无申请记录。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">应用</th>
                  <th scope="col" className="py-2 pr-3 font-medium">类型</th>
                  <th scope="col" className="py-2 pr-3 font-medium">期望限流</th>
                  <th scope="col" className="py-2 pr-3 font-medium">状态</th>
                  <th scope="col" className="py-2 pr-3 font-medium">审批备注</th>
                  <th scope="col" className="py-2 font-medium">时间</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => {
                  const badge = STATUS_LABEL[app.status] ?? {
                    text: app.status,
                    className: 'bg-gray-100 text-gray-700',
                  };
                  return (
                    <tr key={app.id} className="border-t border-season-border">
                      <td className="py-2 pr-3 font-medium">{app.name}</td>
                      <td className="py-2 pr-3 text-xs">{KIND_LABEL[app.kind]}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{app.requestedRateLimit}/分</td>
                      <td className="py-2 pr-3">
                        <span className={cn('rounded px-2 py-0.5 text-xs font-medium', badge.className)}>
                          {badge.text}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-xs text-gray-700">{app.reviewNote || '—'}</td>
                      <td className="py-2 font-mono text-xs text-gray-600">{app.createdAt}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 我的 Token */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="mb-3 text-lg font-bold">我的已签发 Token</h2>
        {tokens.length === 0 ? (
          <p className="text-sm text-gray-600">暂无已签发的 Token（审批通过后显示在此处）。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">名称</th>
                  <th scope="col" className="py-2 pr-3 font-medium">前缀</th>
                  <th scope="col" className="py-2 pr-3 font-medium">类型</th>
                  <th scope="col" className="py-2 pr-3 font-medium">限流</th>
                  <th scope="col" className="py-2 pr-3 font-medium">状态</th>
                  <th scope="col" className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => {
                  const badge = STATUS_LABEL[t.status] ?? {
                    text: t.status,
                    className: 'bg-gray-100 text-gray-700',
                  };
                  return (
                    <tr key={t.id} className="border-t border-season-border">
                      <td className="py-2 pr-3 font-medium">{t.name}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{t.tokenPrefix}</td>
                      <td className="py-2 pr-3 text-xs">{KIND_LABEL[t.kind]}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{t.rateLimit}/分</td>
                      <td className="py-2 pr-3">
                        <span className={cn('rounded px-2 py-0.5 text-xs font-medium', badge.className)}>
                          {badge.text}
                        </span>
                      </td>
                      <td className="py-2">
                        {t.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => void revokeToken(t.id)}
                            className={cn(
                              'rounded border border-season-border px-2.5 py-1 text-xs text-holiday-legal transition hover:border-holiday-legal',
                              FOCUS_RING,
                            )}
                          >
                            吊销
                          </button>
                        ) : (
                          <span className="text-xs text-gray-600">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 我的保存记录 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="mb-3 text-lg font-bold">我的保存记录</h2>
        {records.length === 0 ? (
          <p className="text-sm text-gray-600">
            暂无保存的测算记录。在薪酬计算或退休金计算页点击「保存到个人中心」即可归档到这里。
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">类型</th>
                  <th scope="col" className="py-2 pr-3 font-medium">标题</th>
                  <th scope="col" className="py-2 pr-3 font-medium">保存时间</th>
                  <th scope="col" className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id} className="border-t border-season-border">
                    <td className="py-2 pr-3 text-xs">{RECORD_KIND_LABEL[rec.kind] ?? rec.kind}</td>
                    <td className="py-2 pr-3 font-medium">{rec.title}</td>
                    <td className="py-2 pr-3 font-mono text-xs text-gray-600">{rec.createdAt}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => void deleteRecord(rec.id)}
                        className={cn(
                          'rounded border border-season-border px-2.5 py-1 text-xs text-holiday-legal transition hover:border-holiday-legal',
                          FOCUS_RING,
                        )}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
