'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { clearCurrentUserCache } from '@/lib/authClient';
import { LoginForm } from '@/components/auth/LoginForm';
import { DataScrapingPanel } from '@/components/scraping/DataScrapingPanel';
import { UsersTab } from '@/components/admin/tabs/UsersTab';
import { AuditTab } from '@/components/admin/tabs/AuditTab';
import { SessionsTab } from '@/components/admin/tabs/SessionsTab';
import { SystemTab } from '@/components/admin/tabs/SystemTab';
import { EnvConfigTab } from '@/components/admin/tabs/EnvConfigTab';
import { TabErrorBoundary } from '@/components/admin/TabErrorBoundary';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type {
  ApiTokenInfo,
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
  | 'sessions'
  | 'scraping'
  | 'pension'
  | 'settings'
  | 'env'
  | 'leads'
  | 'audit'
  | 'system';

interface OverviewData {
  initialized: boolean;
  users: number;
  pendingApplications: number;
  activeTokens: number;
  leads: number;
  totalYears: number;
  officialYears: number;
}

/**
 * 后台模块清单。
 *
 * 覆盖平台标配的六类：**总览、账号（用户/会话）、凭据（Token/审批）、
 * 审计、内容数据（抓取/社平）、系统设置与运行信息**。
 */
const TABS: ReadonlyArray<{ key: TabKey; label: string; group: string }> = [
  { key: 'overview', label: '总览', group: '总览' },
  { key: 'approvals', label: 'MCP / API 审批', group: '运营' },
  { key: 'tokens', label: 'Token 管理', group: '运营' },
  { key: 'users', label: '用户管理', group: '运营' },
  { key: 'sessions', label: '会话管理', group: '运营' },
  { key: 'leads', label: '咨询线索', group: '运营' },
  { key: 'scraping', label: '数据抓取设置', group: '数据' },
  { key: 'pension', label: '社平/计发基数', group: '数据' },
  { key: 'settings', label: '系统设置', group: '系统' },
  { key: 'env', label: '环境配置', group: '系统' },
  { key: 'audit', label: '操作日志', group: '系统' },
  { key: 'system', label: '系统信息', group: '系统' },
];

const TAB_GROUPS = Array.from(new Set(TABS.map((item) => item.group)));

/** 管理端侧边栏图标（内联 SVG，避免引入图标库依赖）。 */
function TabIcon({ name }: { name: TabKey }) {
  const paths: Record<TabKey, React.ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    approvals: (
      <>
        <path d="M9 11l3 3 8-8" />
        <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
      </>
    ),
    tokens: (
      <>
        <circle cx="7.5" cy="15.5" r="4.5" />
        <path d="M11 12l9-9" />
        <path d="M17 6l3 3" />
        <path d="M14 9l2 2" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    sessions: (
      <>
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M8 21h8" />
        <path d="M12 17v4" />
      </>
    ),
    leads: (
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    ),
    scraping: (
      <>
        <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
        <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
        <path d="M3 21v-5h5" />
        <path d="M21 3v5h-5" />
      </>
    ),
    pension: (
      <>
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <path d="M8 7h8" />
        <path d="M8 11h3" />
        <path d="M13 11h3" />
        <path d="M8 15h3" />
        <path d="M13 15h3" />
        <path d="M8 18h8" />
      </>
    ),
    settings: (
      <>
        <path d="M4 6h16" />
        <path d="M4 12h16" />
        <path d="M4 18h16" />
        <circle cx="8" cy="6" r="2" />
        <circle cx="16" cy="12" r="2" />
        <circle cx="10" cy="18" r="2" />
      </>
    ),
    env: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="M8 13h2" />
        <path d="M8 17h8" />
      </>
    ),
    audit: (
      <>
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l4 2" />
      </>
    ),
    system: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

/** 未登录 / 未初始化 / 加载状态的居中品牌壳。 */
function AdminAuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-5 flex items-center justify-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-holiday-legal text-base font-bold text-white"
          >
            假
          </span>
          <div>
            <p className="text-sm font-bold leading-5 text-season-text">节假日 · 管理后台</p>
            <p className="text-xs leading-4 text-gray-600">Admin Console</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AdminConsole() {
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [dbBackend, setDbBackend] = useState<'sqlite' | 'mysql'>('sqlite');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');
  const [navOpen, setNavOpen] = useState(false);
  /** 当前标签页的名字（错误边界用）。 */
  const currentTabLabel = TABS.find((t) => t.key === tab)?.label ?? '模块';

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [applications, setApplications] = useState<TokenApplication[]>([]);
  const [tokens, setTokens] = useState<ApiTokenInfo[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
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

  /**
   * 拉取总览 / 审批 / Token / 线索等数据。
   *
   * 过去用的是 `Promise.all`：**任何一个接口失败，整个函数就 reject**，
   * 而调用方 `void loadAdminData()` 没有 catch —— 于是所有列表都停在初始的
   * 空数组上，界面上显示「暂无申请记录 / 暂无线索记录」。
   *
   * 用户看到的是「数据库是空的」，真相却是「服务不可用」——
   * 管理员据此判断业务状态会判断错。
   *
   * 现在改成 `Promise.allSettled`：每个板块独立取数、独立报错，
   * 一个挂了不影响其它板块。
   */
  const loadAdminData = useCallback(async () => {
    const results = await Promise.allSettled([
      fetch('/api/v1/admin/overview', { cache: 'no-store' }),
      fetch('/api/v1/admin/applications', { cache: 'no-store' }),
      fetch('/api/v1/admin/tokens', { cache: 'no-store' }),
      fetch('/api/v1/admin/leads', { cache: 'no-store' }),
      fetch('/api/v1/admin/settings', { cache: 'no-store' }),
      fetch('/api/v1/pension/regions', { cache: 'no-store' }),
    ]);
    const failed: string[] = [];

    const read = async (index: number, label: string): Promise<unknown | null> => {
      const result = results[index];
      if (!result || result.status === 'rejected') {
        failed.push(label);
        return null;
      }
      if (!result.value.ok) {
        failed.push(label);
        return null;
      }
      return result.value.json().catch(() => null);
    };

    const ovBody = (await read(0, '总览')) as { data?: OverviewData } | null;
    if (ovBody?.data) setOverview(ovBody.data);

    const appBody = (await read(1, '申请列表')) as { data?: { applications: TokenApplication[] } } | null;
    if (appBody?.data) setApplications(appBody.data.applications);

    const tokBody = (await read(2, 'Token 列表')) as { data?: { tokens: ApiTokenInfo[] } } | null;
    if (tokBody?.data) setTokens(tokBody.data.tokens);

    const leadBody = (await read(3, '咨询线索')) as { data?: { leads: Lead[] } } | null;
    if (leadBody?.data) setLeads(leadBody.data.leads);

    const setBody = (await read(4, '系统设置')) as { data?: { settings: SystemSettings } } | null;
    if (setBody?.data) {
      setSettings(setBody.data.settings);
      setHostsText((setBody.data.settings.proxyAllowHosts ?? []).join(','));
    }

    const penBody = (await read(5, '社平数据')) as { data?: { regions: PensionBase[] } } | null;
    if (penBody?.data) {
      setPensionRegions(penBody.data.regions);
      const drafts: Record<string, { year: number; wageBase: number; transitionCoeff: number }> = {};
      for (const r of penBody.data.regions) {
        drafts[r.regionCode] = {
          year: r.year,
          wageBase: r.wageBase,
          transitionCoeff: r.transitionCoeff,
        };
      }
      setRegionDrafts(drafts);
    }

    if (failed.length > 0) {
      setError(`以下板块读取失败：${failed.join('、')}。可能是服务暂时不可用，请点「刷新数据」重试。`);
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
        maintenanceMode: settings.maintenanceMode,
        maintenanceNotice: settings.maintenanceNotice,
        footerNote: settings.footerNote,
        allowRegistration: settings.allowRegistration,
        requireTokenForMcp: settings.requireTokenForMcp,
        anonymousRateLimit: settings.anonymousRateLimit,
        keyedRateLimit: settings.keyedRateLimit,
        proxyAllowHosts: hostsText
          .split(/[,，\s]+/)
          .map((v) => v.trim())
          .filter(Boolean),
        govCnEnabled: settings.govCnEnabled,
        defaultYears: settings.defaultYears,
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
    // 登录态没了，清掉单例缓存，否则顶栏还显示「用户中心」。
    clearCurrentUserCache();
    setUser(null);
  }

  if (loading) {
    return (
      <AdminAuthFrame>
        <div className="rounded-xl border border-season-border bg-season-surface p-6 text-center text-sm text-gray-600 shadow-sm">
          正在检查系统初始化状态…
        </div>
      </AdminAuthFrame>
    );
  }

  // 1) 管理中心必须登录后才能进入：未初始化时引导前往 /init，不在此绕过登录。
  if (!initialized) {
    return (
      <AdminAuthFrame>
        <section className="rounded-xl border border-season-border bg-season-surface p-6 shadow-sm">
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
      </AdminAuthFrame>
    );
  }

  // 2) 未登录或非管理员
  if (!user || user.role !== 'admin') {
    return (
      <AdminAuthFrame>
        <section className="rounded-xl border border-season-border bg-season-surface p-6 shadow-sm">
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
      </AdminAuthFrame>
    );
  }

  // 3) 管理员后台独立布局：固定侧边栏 + 顶栏 + 内容区
  return (
    <div className="min-h-screen bg-season-bg text-season-text">
      {navOpen && (
        <button
          type="button"
          aria-label="关闭导航"
          onClick={() => setNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-season-border bg-season-surface transition-transform duration-200 lg:translate-x-0',
          navOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-season-border px-5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-holiday-legal text-sm font-bold text-white"
          >
            假
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-5 text-season-text">节假日</p>
            <p className="truncate text-[11px] leading-4 text-gray-600">管理后台 · Admin Console</p>
          </div>
          <button
            type="button"
            onClick={() => setNavOpen(false)}
            aria-label="关闭导航"
            className={cn(
              'rounded-md p-1.5 text-gray-600 transition hover:bg-season-bg hover:text-season-text lg:hidden',
              FOCUS_RING,
            )}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav aria-label="后台模块" className="flex-1 overflow-y-auto px-3 py-4">
          {TAB_GROUPS.map((group) => (
            <div key={group} className="mb-5 last:mb-0">
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                {group}
              </p>
              <div className="space-y-0.5">
                {TABS.filter((item) => item.group === group).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      setNavOpen(false);
                    }}
                    // 当前模块不能只靠颜色区分：读屏用户需要知道自己在哪一页。
                    aria-current={tab === item.key ? 'page' : undefined}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md border-l-2 px-3 py-2 text-left text-sm transition',
                      tab === item.key
                        ? 'border-season-accent bg-season-accent/10 font-semibold text-season-accent'
                        : 'border-transparent text-gray-700 hover:bg-season-bg hover:text-season-text',
                      FOCUS_RING,
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <TabIcon name={item.key} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.key === 'approvals' && overview && overview.pendingApplications > 0 && (
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-1.5 py-0.5 text-[11px] leading-none',
                          tab === item.key
                            ? 'bg-season-accent text-white'
                            : 'bg-holiday-legal/10 text-holiday-legal',
                        )}
                      >
                        {overview.pendingApplications}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-season-border p-3">
          <div className="mb-2.5 flex items-center gap-2.5 rounded-lg bg-season-bg/70 px-2.5 py-2">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-season-accent/10 text-xs font-bold text-season-accent"
            >
              {user.username.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-season-text">{user.username}</p>
              <p className="truncate text-[11px] text-gray-600">
                {user.email || '管理员'} · {dbBackend === 'mysql' ? 'MySQL' : 'SQLite'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              href="/"
              className={cn(
                'flex-1 rounded-md border border-season-border px-2.5 py-1.5 text-center text-xs text-gray-700 transition hover:border-season-accent hover:text-season-accent',
                FOCUS_RING,
              )}
            >
              返回前台
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className={cn(
                'flex-1 rounded-md border border-season-border px-2.5 py-1.5 text-xs text-gray-700 transition hover:border-holiday-legal hover:text-holiday-legal',
                FOCUS_RING,
              )}
            >
              退出登录
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-season-border bg-season-surface/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="打开导航"
              className={cn(
                'rounded-md border border-season-border p-2 text-gray-700 transition hover:border-season-accent lg:hidden',
                FOCUS_RING,
              )}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="min-w-0">
              <p className="truncate text-[11px] text-gray-600">管理后台 / {currentTabLabel}</p>
              <h1 className="truncate text-base font-semibold text-season-text">{currentTabLabel}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-full border border-season-border px-2.5 py-1 text-[11px] text-gray-600 sm:inline">
              {user.username} · {dbBackend === 'mysql' ? 'MySQL' : 'SQLite'}
            </span>
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className={cn(
                'rounded-md border border-season-border px-3 py-1.5 text-xs text-gray-700 transition hover:border-season-accent hover:text-season-accent',
                FOCUS_RING,
              )}
            >
              刷新数据
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[90rem] flex-1 space-y-4 p-4 sm:p-6">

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

      {/*
        每个标签页的内容包在**独立的**错误边界里（`key={tab}` 让切换标签时
        重新挂载）。这样某个模块的数据格式出问题，不会把整个后台变成错误页 ——
        管理员还能切到别的模块继续干活。
      */}
      <TabErrorBoundary key={tab} label={currentTabLabel}>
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

      {tab === 'users' && <UsersTab />}

      {tab === 'sessions' && <SessionsTab />}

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
            <label className="block text-sm">
              <span className="mb-1 block font-medium">页脚附加说明（备案号 / 联系方式）</span>
              <input
                value={settings.footerNote}
                onChange={(e) =>
                  setSettings((p) => (p ? { ...p, footerNote: e.target.value } : p))
                }
                placeholder="可留空"
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">
                默认提供的年份（逗号分隔，影响万年历与节假日的默认范围）
              </span>
              <input
                value={settings.defaultYears.join(',')}
                onChange={(e) =>
                  setSettings((p) =>
                    p
                      ? {
                          ...p,
                          defaultYears: e.target.value
                            .split(/[,，\s]+/)
                            .map((v) => Number(v.trim()))
                            .filter((v) => Number.isInteger(v) && v >= 2000 && v <= 2100),
                        }
                      : p,
                  )
                }
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">维护模式公告（开启维护模式时展示）</span>
              <textarea
                value={settings.maintenanceNotice}
                onChange={(e) =>
                  setSettings((p) => (p ? { ...p, maintenanceNotice: e.target.value } : p))
                }
                rows={2}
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
                  checked={settings.maintenanceMode}
                  onChange={(e) =>
                    setSettings((p) => (p ? { ...p, maintenanceMode: e.target.checked } : p))
                  }
                />
                维护模式（对访客显示公告，API 仍可用）
              </label>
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

      {tab === 'audit' && <AuditTab />}

      {tab === 'env' && <EnvConfigTab />}

      {tab === 'system' && <SystemTab />}
        </TabErrorBoundary>
        </main>
      </div>
    </div>
  );
}
