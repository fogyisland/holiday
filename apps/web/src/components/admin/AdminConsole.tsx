'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LoginForm } from '@/components/auth/LoginForm';
import { DataScrapingPanel } from '@/components/scraping/DataScrapingPanel';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type {
  ApiTokenInfo,
  AuditLog,
  Lead,
  PensionBase,
  PublicUser,
  SystemSettings,
  TokenApplication,
} from '@holiday/shared';

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

type TabKey =
  | 'overview'
  | 'approvals'
  | 'tokens'
  | 'users'
  | 'scraping'
  | 'pension'
  | 'settings'
  | 'leads'
  | 'audit';

interface OverviewData {
  initialized: boolean;
  users: number;
  pendingApplications: number;
  activeTokens: number;
  leads: number;
  totalYears: number;
  officialYears: number;
}

const TABS: ReadonlyArray<{ key: TabKey; label: string }> = [
  { key: 'overview', label: '总览' },
  { key: 'approvals', label: 'MCP / API 审批' },
  { key: 'tokens', label: 'Token 管理' },
  { key: 'users', label: '用户管理' },
  { key: 'scraping', label: '数据抓取设置' },
  { key: 'pension', label: '社平/计发基数' },
  { key: 'settings', label: '系统设置' },
  { key: 'leads', label: '咨询线索' },
  { key: 'audit', label: '操作日志' },
];

export function AdminConsole() {
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [dbBackend, setDbBackend] = useState<'sqlite' | 'mysql'>('sqlite');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [applications, setApplications] = useState<TokenApplication[]>([]);
  const [tokens, setTokens] = useState<ApiTokenInfo[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [pensionRegions, setPensionRegions] = useState<PensionBase[]>([]);
  const [regionDrafts, setRegionDrafts] = useState<Record<string, { year: number; wageBase: number; transitionCoeff: number }>>({});
  const [hostsText, setHostsText] = useState('');

  const [issuedSecret, setIssuedSecret] = useState<{
    name: string;
    prefix: string;
    secret: string;
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewLimits, setReviewLimits] = useState<Record<string, number>>({});

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const statusRes = await fetch('/api/v1/system/status', { cache: 'no-store' });
      const statusBody = (await statusRes.json().catch(() => null)) as {
        data?: { initialized?: boolean; dbBackend?: 'sqlite' | 'mysql' };
      } | null;
      const isInit = Boolean(statusBody?.data?.initialized);
      setInitialized(isInit);
      if (statusBody?.data?.dbBackend) setDbBackend(statusBody.data.dbBackend);

      if (!isInit) {
        setUser(null);
        return;
      }

      const meRes = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (!meRes.ok) {
        setUser(null);
        return;
      }
      const meBody = (await meRes.json().catch(() => null)) as {
        data?: { user?: PublicUser };
      } | null;
      setUser(meBody?.data?.user ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    const [ovRes, appRes, tokRes, usrRes, setRes, leadRes, logRes, penRes] = await Promise.all([
      fetch('/api/v1/admin/overview', { cache: 'no-store' }),
      fetch('/api/v1/admin/applications', { cache: 'no-store' }),
      fetch('/api/v1/admin/tokens', { cache: 'no-store' }),
      fetch('/api/v1/admin/users', { cache: 'no-store' }),
      fetch('/api/v1/admin/settings', { cache: 'no-store' }),
      fetch('/api/v1/admin/leads', { cache: 'no-store' }),
      fetch('/api/v1/admin/audit-logs', { cache: 'no-store' }),
      fetch('/api/v1/pension/regions', { cache: 'no-store' }),
    ]);

    if (ovRes.ok) {
      const b = (await ovRes.json()) as { data: OverviewData };
      setOverview(b.data);
    }
    if (appRes.ok) {
      const b = (await appRes.json()) as { data: { applications: TokenApplication[] } };
      setApplications(b.data.applications);
    }
    if (tokRes.ok) {
      const b = (await tokRes.json()) as { data: { tokens: ApiTokenInfo[] } };
      setTokens(b.data.tokens);
    }
    if (usrRes.ok) {
      const b = (await usrRes.json()) as { data: { users: PublicUser[] } };
      setUsers(b.data.users);
    }
    if (setRes.ok) {
      const b = (await setRes.json()) as { data: { settings: SystemSettings } };
      setSettings(b.data.settings);
      setHostsText((b.data.settings.proxyAllowHosts ?? []).join(','));
    }
    if (leadRes.ok) {
      const b = (await leadRes.json()) as { data: { leads: Lead[] } };
      setLeads(b.data.leads);
    }
    if (logRes.ok) {
      const b = (await logRes.json()) as { data: { logs: AuditLog[] } };
      setLogs(b.data.logs);
    }
    if (penRes.ok) {
      const b = (await penRes.json()) as { data: { regions: PensionBase[] } };
      setPensionRegions(b.data.regions);
      const drafts: Record<string, { year: number; wageBase: number; transitionCoeff: number }> = {};
      for (const r of b.data.regions) {
        drafts[r.regionCode] = {
          year: r.year,
          wageBase: r.wageBase,
          transitionCoeff: r.transitionCoeff,
        };
      }
      setRegionDrafts(drafts);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (initialized && user?.role === 'admin') {
      void loadAdminData();
    }
  }, [initialized, user, loadAdminData]);

  async function reviewApplication(app: TokenApplication, action: 'approve' | 'reject') {
    setError(null);
    setMessage(null);
    setIssuedSecret(null);
    const res = await fetch(`/api/v1/admin/applications/${app.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        note: reviewNotes[app.id] ?? '',
        rateLimit: reviewLimits[app.id] ?? app.requestedRateLimit,
      }),
    });
    const body = (await res.json().catch(() => null)) as {
      data?: { issuedToken?: { prefix: string; secret: string } | null };
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      setError(body?.error?.message ?? '审批操作失败');
      return;
    }
    if (body?.data?.issuedToken) {
      setIssuedSecret({
        name: app.name,
        prefix: body.data.issuedToken.prefix,
        secret: body.data.issuedToken.secret,
      });
      setMessage(`已批准「${app.name}」并签发 Token（仅本次展示明文，请立即复制保存）。`);
    } else {
      setMessage(`已驳回「${app.name}」。`);
    }
    await loadAdminData();
  }

  async function revokeToken(id: string) {
    setError(null);
    const res = await fetch(`/api/v1/admin/tokens/${id}/revoke`, { method: 'POST' });
    if (!res.ok) {
      setError('吊销 Token 失败');
      return;
    }
    setMessage('Token 已吊销');
    await loadAdminData();
  }

  async function toggleUserStatus(u: PublicUser) {
    setError(null);
    const next = u.status === 'active' ? 'disabled' : 'active';
    const res = await fetch(`/api/v1/admin/users/${u.id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    if (!res.ok) {
      setError(body?.error?.message ?? '修改用户状态失败');
      return;
    }
    setMessage(`用户 ${u.username} 已${next === 'active' ? '启用' : '禁用'}`);
    await loadAdminData();
  }

  async function toggleUserRole(u: PublicUser) {
    setError(null);
    const next = u.role === 'admin' ? 'user' : 'admin';
    const res = await fetch(`/api/v1/admin/users/${u.id}/role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: next }),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    if (!res.ok) {
      setError(body?.error?.message ?? '修改角色失败');
      return;
    }
    setMessage(`用户 ${u.username} 角色已变更为 ${next}`);
    await loadAdminData();
  }

  async function savePensionRegion(region: PensionBase) {
    const draft = regionDrafts[region.regionCode];
    if (!draft) return;
    setError(null);
    setMessage(null);
    const res = await fetch('/api/v1/admin/pension-bases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        regionCode: region.regionCode,
        regionName: region.regionName,
        year: draft.year,
        wageBase: draft.wageBase,
        transitionCoeff: draft.transitionCoeff,
        source: 'manual',
        sourceUrl: region.sourceUrl,
        note: region.note,
      }),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    if (!res.ok) {
      setError(body?.error?.message ?? `保存 ${region.regionName} 失败`);
      return;
    }
    setMessage(`已更新 ${region.regionName} ${draft.year} 年计发基数为 ${draft.wageBase} 元/月`);
    await loadAdminData();
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setError(null);
    setMessage(null);
    const res = await fetch('/api/v1/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        siteName: settings.siteName,
        siteDescription: settings.siteDescription,
        allowRegistration: settings.allowRegistration,
        requireTokenForMcp: settings.requireTokenForMcp,
        anonymousRateLimit: settings.anonymousRateLimit,
        keyedRateLimit: settings.keyedRateLimit,
        proxyAllowHosts: hostsText
          .split(/[,，\s]+/)
          .map((v) => v.trim())
          .filter(Boolean),
        govCnEnabled: settings.govCnEnabled,
      }),
    });
    const body = (await res.json().catch(() => null)) as {
      data?: { settings?: SystemSettings };
      error?: { message?: string };
    } | null;
    if (!res.ok || !body?.data?.settings) {
      setError(body?.error?.message ?? '保存设置失败');
      return;
    }
    setSettings(body.data.settings);
    setHostsText(body.data.settings.proxyAllowHosts.join(','));
    setMessage('系统设置已保存到数据库。');
  }

  async function logout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    setUser(null);
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-6 text-sm text-gray-600">
        正在检查系统初始化状态…
      </div>
    );
  }

  // 1) 管理中心必须登录后才能进入：未初始化时引导前往 /init，不在此绕过登录。
  if (!initialized) {
    return (
      <section className="mx-auto max-w-md rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="text-lg font-bold">请先完成系统初始化</h2>
        <p className="mt-2 text-sm text-gray-600">
          管理中心必须使用管理员账号登录后才能进入。当前系统尚未初始化，请先前往{' '}
          <code>/init</code> 创建管理员账号并配置数据库。
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/init"
            className={cn(
              'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            前往系统初始化（/init）
          </Link>
          <Link
            href="/login"
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            已有账号去登录
          </Link>
        </div>
      </section>
    );
  }

  // 2) 未登录或非管理员
  if (!user || user.role !== 'admin') {
    return (
      <section className="mx-auto max-w-md rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="text-lg font-bold">管理员登录</h2>
        <p className="mt-1 mb-4 text-sm text-gray-600">
          数据抓取设置、MCP / Token 审批与系统设置均需管理员登录后台后操作。
        </p>
        {user && user.role !== 'admin' && (
          <p className="mb-4 rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
            当前账号（{user.username}）不是管理员，请切换管理员账号登录。
          </p>
        )}
        <LoginForm redirectTo="/admin" />
      </section>
    );
  }

  // 3) 管理员后台主体
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-season-border bg-season-surface px-5 py-3">
        <p className="text-sm text-gray-700">
          当前管理员：<strong className="text-gray-900">{user.username}</strong>（{user.email}）
          <span className="ml-2 rounded bg-season-bg px-2 py-0.5 font-mono text-xs text-gray-700">
            数据库：{dbBackend === 'mysql' ? 'MySQL' : 'SQLite'}
          </span>
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className={cn(
              'rounded border border-season-border px-3 py-1.5 text-xs transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            刷新数据
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className={cn(
              'rounded border border-season-border px-3 py-1.5 text-xs transition hover:border-holiday-legal hover:text-holiday-legal',
              FOCUS_RING,
            )}
          >
            退出登录
          </button>
        </div>
      </div>

      {/* 标签导航 */}
      <nav aria-label="后台模块" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'rounded border px-3.5 py-1.5 text-sm transition',
              tab === item.key
                ? 'border-holiday-legal bg-holiday-legal font-semibold text-white'
                : 'border-season-border bg-season-surface text-gray-700 hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            {item.label}
            {item.key === 'approvals' && overview && overview.pendingApplications > 0 && (
              <span className="ml-1.5 rounded-full bg-season-surface/25 px-1.5 py-0.5 text-xs">
                {overview.pendingApplications}
              </span>
            )}
          </button>
        ))}
      </nav>

      {issuedSecret && (
        <div className="rounded-lg border-2 border-holiday-yi bg-holiday-yi/5 p-4">
          <p className="text-sm font-bold text-holiday-yi">
            已签发「{issuedSecret.name}」的 Token（仅此次显示明文，请立即复制发给申请人）
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="flex-1 break-all rounded border border-season-border bg-season-surface px-3 py-2 text-xs">
              {issuedSecret.secret}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(issuedSecret.secret);
                setMessage('Token 已复制到剪贴板');
              }}
              className={cn(
                'rounded bg-holiday-yi px-3 py-2 text-xs font-semibold text-white',
                FOCUS_RING,
              )}
            >
              复制 Token
            </button>
          </div>
        </div>
      )}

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

      {tab === 'overview' && overview && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: '注册用户', value: overview.users },
            { label: '待审批 MCP/API 申请', value: overview.pendingApplications },
            { label: '有效 Token', value: overview.activeTokens },
            { label: '咨询线索', value: overview.leads },
            { label: '数据库假日年份', value: overview.totalYears },
            { label: '官方公告年份', value: overview.officialYears },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-season-border bg-season-surface p-5"
            >
              <p className="text-xs text-gray-600">{stat.label}</p>
              <p className="mt-1 font-mono text-3xl font-bold text-season-accent">{stat.value}</p>
            </div>
          ))}
        </section>
      )}

      {tab === 'approvals' && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-3 text-lg font-bold">MCP / API 申请审批</h2>
          {applications.length === 0 ? (
            <p className="text-sm text-gray-600">暂无申请记录。</p>
          ) : (
            <div className="space-y-4">
              {applications.map((app) => (
                <article key={app.id} className="rounded-lg border border-season-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        {app.name}{' '}
                        <span className="ml-1 rounded bg-season-bg px-2 py-0.5 font-mono text-xs font-normal uppercase">
                          {app.kind}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-gray-600">
                        申请人：{app.username ?? app.userId}（{app.email ?? '—'}）· 期望限流{' '}
                        {app.requestedRateLimit}/分 · {app.createdAt}
                      </p>
                    </div>
                    <span className="rounded bg-season-bg px-2.5 py-0.5 text-xs font-medium">
                      {app.status === 'pending'
                        ? '待审批'
                        : app.status === 'approved'
                          ? '已通过'
                          : '已驳回'}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-gray-700">{app.purpose}</p>

                  {app.status === 'pending' ? (
                    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-season-border pt-3">
                      <label className="min-w-[12rem] flex-1 text-xs">
                        <span className="mb-1 block text-gray-600">审批备注</span>
                        <input
                          value={reviewNotes[app.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((p) => ({ ...p, [app.id]: e.target.value }))
                          }
                          className={INPUT_CLASS}
                          placeholder="可选，如：限流按 600/分批准"
                        />
                      </label>
                      <label className="w-28 text-xs">
                        <span className="mb-1 block text-gray-600">批准限流/分</span>
                        <input
                          type="number"
                          min={60}
                          max={10000}
                          value={reviewLimits[app.id] ?? app.requestedRateLimit}
                          onChange={(e) =>
                            setReviewLimits((p) => ({ ...p, [app.id]: Number(e.target.value) }))
                          }
                          className={INPUT_CLASS}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void reviewApplication(app, 'approve')}
                        className={cn(
                          'rounded bg-holiday-yi px-4 py-2 text-xs font-semibold text-white',
                          FOCUS_RING,
                        )}
                      >
                        批准并签发
                      </button>
                      <button
                        type="button"
                        onClick={() => void reviewApplication(app, 'reject')}
                        className={cn(
                          'rounded border border-holiday-legal px-4 py-2 text-xs font-semibold text-holiday-legal',
                          FOCUS_RING,
                        )}
                      >
                        驳回
                      </button>
                    </div>
                  ) : (
                    app.reviewNote && (
                      <p className="mt-2 text-xs text-gray-600">
                        审批备注：{app.reviewNote}（审批人：{app.reviewedBy ?? '—'}）
                      </p>
                    )
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'tokens' && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-3 text-lg font-bold">已签发 Token 管理</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">名称</th>
                  <th scope="col" className="py-2 pr-3 font-medium">所属用户</th>
                  <th scope="col" className="py-2 pr-3 font-medium">前缀</th>
                  <th scope="col" className="py-2 pr-3 font-medium">类型</th>
                  <th scope="col" className="py-2 pr-3 font-medium">限流</th>
                  <th scope="col" className="py-2 pr-3 font-medium">状态</th>
                  <th scope="col" className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => (
                  <tr key={t.id} className="border-t border-season-border">
                    <td className="py-2 pr-3 font-medium">{t.name}</td>
                    <td className="py-2 pr-3 text-xs">{t.username ?? t.userId}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{t.tokenPrefix}</td>
                    <td className="py-2 pr-3 font-mono text-xs uppercase">{t.kind}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{t.rateLimit}/分</td>
                    <td className="py-2 pr-3 text-xs">{t.status === 'active' ? '有效' : '已吊销'}</td>
                    <td className="py-2">
                      {t.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => void revokeToken(t.id)}
                          className={cn(
                            'rounded border border-season-border px-2.5 py-1 text-xs text-holiday-legal hover:border-holiday-legal',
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
                ))}
                {tokens.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-3 text-sm text-gray-600">
                      暂无已签发 Token。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'users' && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-3 text-lg font-bold">用户管理</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">用户名</th>
                  <th scope="col" className="py-2 pr-3 font-medium">邮箱</th>
                  <th scope="col" className="py-2 pr-3 font-medium">角色</th>
                  <th scope="col" className="py-2 pr-3 font-medium">状态</th>
                  <th scope="col" className="py-2 pr-3 font-medium">最近登录</th>
                  <th scope="col" className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-season-border">
                    <td className="py-2 pr-3 font-medium">{u.username}</td>
                    <td className="py-2 pr-3 text-xs">{u.email}</td>
                    <td className="py-2 pr-3 text-xs">{u.role === 'admin' ? '管理员' : '普通用户'}</td>
                    <td className="py-2 pr-3 text-xs">{u.status === 'active' ? '正常' : '已禁用'}</td>
                    <td className="py-2 pr-3 font-mono text-xs text-gray-600">{u.lastLoginAt || '—'}</td>
                    <td className="flex gap-2 py-2">
                      <button
                        type="button"
                        onClick={() => void toggleUserRole(u)}
                        className={cn(
                          'rounded border border-season-border px-2.5 py-1 text-xs hover:border-season-accent',
                          FOCUS_RING,
                        )}
                      >
                        {u.role === 'admin' ? '设为普通' : '设为管理'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleUserStatus(u)}
                        className={cn(
                          'rounded border border-season-border px-2.5 py-1 text-xs hover:border-holiday-legal hover:text-holiday-legal',
                          FOCUS_RING,
                        )}
                      >
                        {u.status === 'active' ? '禁用' : '启用'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'scraping' && (
        <section>
          <DataScrapingPanel />
        </section>
      )}

      {tab === 'pension' && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-1 text-lg font-bold">全国 31 省/市养老金计发基数管理</h2>
          <p className="mb-4 text-xs text-gray-600">
            覆盖全部 31 个省级行政区，保存后退休金计算页下拉框实时生效。
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">地区</th>
                  <th scope="col" className="py-2 pr-3 font-medium">年份</th>
                  <th scope="col" className="py-2 pr-3 font-medium">计发基数（元/月）</th>
                  <th scope="col" className="py-2 pr-3 font-medium">过渡系数</th>
                  <th scope="col" className="py-2 pr-3 font-medium">备注</th>
                  <th scope="col" className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {pensionRegions.map((region) => {
                  const draft = regionDrafts[region.regionCode] ?? {
                    year: region.year,
                    wageBase: region.wageBase,
                    transitionCoeff: region.transitionCoeff,
                  };
                  return (
                    <tr key={region.regionCode} className="border-t border-season-border">
                      <td className="py-2 pr-3 font-medium">{region.regionName}</td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          min={2000}
                          max={2100}
                          value={draft.year}
                          onChange={(e) =>
                            setRegionDrafts((p) => ({
                              ...p,
                              [region.regionCode]: { ...draft, year: Number(e.target.value) },
                            }))
                          }
                          className="w-20 rounded border border-season-border bg-season-surface px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          min={1000}
                          max={100000}
                          value={draft.wageBase}
                          onChange={(e) =>
                            setRegionDrafts((p) => ({
                              ...p,
                              [region.regionCode]: { ...draft, wageBase: Number(e.target.value) },
                            }))
                          }
                          className="w-28 rounded border border-season-border bg-season-surface px-2 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          step={0.001}
                          min={0.005}
                          max={0.03}
                          value={draft.transitionCoeff}
                          onChange={(e) =>
                            setRegionDrafts((p) => ({
                              ...p,
                              [region.regionCode]: {
                                ...draft,
                                transitionCoeff: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-20 rounded border border-season-border bg-season-surface px-2 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-3 text-xs text-gray-600">{region.note || '—'}</td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => void savePensionRegion(region)}
                          className={cn(
                            'rounded border border-season-border px-2.5 py-1 text-xs hover:border-season-accent',
                            FOCUS_RING,
                          )}
                        >
                          保存
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'settings' && settings && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-1 text-lg font-bold">系统设置（持久化到数据库）</h2>
          <p className="mb-4 text-xs text-gray-600">
            所有修改实时写入数据库 <code>system_settings</code> 表（生产默认 MySQL，配置{' '}
            <code>MYSQL_URL</code> 或 <code>MYSQL_HOST</code> 即启用；未配置或显式{' '}
            <code>DB_BACKEND=sqlite</code> 时回退 SQLite）。
          </p>
          <form onSubmit={saveSettings} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">站点名称</span>
                <input
                  value={settings.siteName}
                  onChange={(e) => setSettings((p) => (p ? { ...p, siteName: e.target.value } : p))}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">代理抓取白名单（逗号分隔）</span>
                <input
                  value={hostsText}
                  onChange={(e) => setHostsText(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">站点简介</span>
              <input
                value={settings.siteDescription}
                onChange={(e) =>
                  setSettings((p) => (p ? { ...p, siteDescription: e.target.value } : p))
                }
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">匿名 API 限流（次/分）</span>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={settings.anonymousRateLimit}
                  onChange={(e) =>
                    setSettings((p) =>
                      p ? { ...p, anonymousRateLimit: Number(e.target.value) } : p,
                    )
                  }
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">持 Token 限流（次/分）</span>
                <input
                  type="number"
                  min={10}
                  max={100000}
                  value={settings.keyedRateLimit}
                  onChange={(e) =>
                    setSettings((p) =>
                      p ? { ...p, keyedRateLimit: Number(e.target.value) } : p,
                    )
                  }
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-6 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.allowRegistration}
                  onChange={(e) =>
                    setSettings((p) => (p ? { ...p, allowRegistration: e.target.checked } : p))
                  }
                />
                允许用户公开注册
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.requireTokenForMcp}
                  onChange={(e) =>
                    setSettings((p) => (p ? { ...p, requireTokenForMcp: e.target.checked } : p))
                  }
                />
                MCP 启用 Token 审批门禁（开启后匿名调用 /mcp 返回 401）
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.govCnEnabled}
                  onChange={(e) =>
                    setSettings((p) => (p ? { ...p, govCnEnabled: e.target.checked } : p))
                  }
                />
                启用 gov.cn 自动抓取
              </label>
            </div>
            <button
              type="submit"
              className={cn(
                'rounded bg-holiday-legal px-5 py-2 text-sm font-semibold text-white transition hover:brightness-90',
                FOCUS_RING,
              )}
            >
              保存系统设置
            </button>
          </form>
        </section>
      )}

      {tab === 'leads' && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-3 text-lg font-bold">咨询线索</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">时间</th>
                  <th scope="col" className="py-2 pr-3 font-medium">称呼</th>
                  <th scope="col" className="py-2 pr-3 font-medium">邮箱</th>
                  <th scope="col" className="py-2 pr-3 font-medium">用途</th>
                  <th scope="col" className="py-2 font-medium">说明</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id} className="border-t border-season-border">
                    <td className="py-2 pr-3 font-mono text-xs text-gray-600">{lead.createdAt}</td>
                    <td className="py-2 pr-3 font-medium">{lead.name}</td>
                    <td className="py-2 pr-3 text-xs">{lead.email}</td>
                    <td className="py-2 pr-3 text-xs">{lead.plan || '—'}</td>
                    <td className="py-2 text-xs text-gray-700">{lead.message}</td>
                  </tr>
                ))}
                {leads.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-3 text-sm text-gray-600">
                      暂无线索记录。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'audit' && (
        <section className="rounded-lg border border-season-border bg-season-surface p-5">
          <h2 className="mb-3 text-lg font-bold">操作日志</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">时间</th>
                  <th scope="col" className="py-2 pr-3 font-medium">操作人</th>
                  <th scope="col" className="py-2 pr-3 font-medium">动作</th>
                  <th scope="col" className="py-2 font-medium">详情</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-t border-season-border">
                    <td className="py-2 pr-3 font-mono text-xs text-gray-600">{log.createdAt}</td>
                    <td className="py-2 pr-3 text-xs">{log.actorName || 'system'}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{log.action}</td>
                    <td className="py-2 text-xs text-gray-700">{log.detail || '—'}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-3 text-sm text-gray-600">
                      暂无操作日志。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
