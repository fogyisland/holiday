'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { PublicUser } from '@holiday/shared';

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

export function SystemInitForm({
  onInitialized,
}: {
  /** 可选回调：在 /admin 内嵌时直接切换状态，不跳转。 */
  onInitialized?: (user: PublicUser) => void;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(!onInitialized);
  const [alreadyInitialized, setAlreadyInitialized] = useState(false);

  const [form, setForm] = useState({
    username: 'admin',
    email: '',
    password: '',
    siteName: '节假日',
    siteDescription: '免费开源的中国节假日、黄历、万年历与薪酬计算数据服务',
    allowRegistration: true,
    // 默认开启 MCP Token 门禁：MCP 里的排课/排班工具是纯计算型开销，
    // 匿名开放等于把 CPU 摆在公网上。取消勾选即可改为匿名开放。
    requireTokenForMcp: true,
    anonymousRateLimit: 120,
    keyedRateLimit: 600,
    proxyAllowHosts: 'www.gov.cn,gov.cn,sousuo.www.gov.cn,www.moe.gov.cn,moe.gov.cn',
    govCnEnabled: true,
    mysqlHost: '127.0.0.1',
    mysqlPort: 3306,
    mysqlUser: 'root',
    mysqlPassword: '',
    mysqlDatabase: 'holiday',
    initMysqlSchema: true,
  });
  const [dbBusy, setDbBusy] = useState(false);
  const [dbStatus, setDbStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (onInitialized) return;
    let cancelled = false;
    fetch('/api/v1/system/status', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body: { data?: { initialized?: boolean } }) => {
        if (cancelled) return;
        setAlreadyInitialized(Boolean(body.data?.initialized));
      })
      .catch(() => {
        if (!cancelled) setAlreadyInitialized(false);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onInitialized]);

  // 已初始化后 /init 被锁定：自动跳回默认首页。
  useEffect(() => {
    if (!alreadyInitialized || onInitialized) return;
    router.replace('/');
    router.refresh();
  }, [alreadyInitialized, onInitialized, router]);

  async function testMysql() {
    setDbBusy(true);
    setDbStatus(null);
    setError(null);
    try {
      const res = await fetch('/api/v1/system/test-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // 只传 initSchema：连接目标由服务端的 MYSQL_URL 决定。
        // 接口不接受请求指定的主机/账号/密码 —— 全新部署时它对外完全公开，
        // 若能指定目标就等于把服务变成内网扫描器与 MySQL 爆破器。
        body: JSON.stringify({ initSchema: form.initMysqlSchema }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { serverVersion?: string; tablesInitialized?: boolean };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `MySQL 连接测试失败（${res.status}）`);
      }
      setDbStatus(
        `连接成功（MySQL ${body.data.serverVersion ?? 'unknown'}）${
          body.data.tablesInitialized ? '，已完成 schema.mysql.sql 建表初始化' : ''
        }`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MySQL 连接测试失败');
    } finally {
      setDbBusy(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/system/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.username,
          email: form.email,
          password: form.password,
          siteName: form.siteName,
          siteDescription: form.siteDescription,
          allowRegistration: form.allowRegistration,
          requireTokenForMcp: form.requireTokenForMcp,
          anonymousRateLimit: form.anonymousRateLimit,
          keyedRateLimit: form.keyedRateLimit,
          proxyAllowHosts: form.proxyAllowHosts
            .split(/[,，\s]+/)
            .map((v) => v.trim())
            .filter(Boolean),
          govCnEnabled: form.govCnEnabled,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { user?: PublicUser };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data?.user) {
        throw new Error(body?.error?.message ?? `初始化失败（${res.status}）`);
      }
      if (onInitialized) {
        onInitialized(body.data.user);
      } else {
        // 初始化完成，/init 已锁定：进入默认首页。
        router.replace('/');
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '初始化失败');
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <div className="rounded-lg border border-season-border bg-season-surface p-6 text-sm text-gray-600">
        正在检查系统初始化状态…
      </div>
    );
  }

  if (alreadyInitialized) {
    return (
      <section className="mx-auto max-w-lg rounded-lg border border-season-border bg-season-surface p-6">
        <h2 className="text-lg font-bold">系统已完成初始化</h2>
        <p className="mt-2 text-sm text-gray-700">
          初始化向导已锁定，正在自动跳转到首页…
        </p>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl rounded-lg border border-season-border bg-season-surface p-6">
      <h2 className="text-xl font-bold">系统初始化向导</h2>
      <p className="mt-1 text-sm text-gray-600">
        创建首个管理员账号并设置初始参数，所有内容将写入数据库。
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <fieldset className="space-y-3 rounded-lg border border-season-border bg-season-bg/50 p-4">
          <legend className="px-1 text-sm font-semibold">MySQL 数据库连接</legend>
          <p className="text-xs text-gray-600">
            下面的值是<b>参考值</b>：要切换数据库，请把它们写进仓库根目录的 <code>.env</code>
            （<code>MYSQL_URL=mysql://用户:密码@主机:3306/库名</code>）并重启服务。
            「测试连接」只会连<b>服务当前已配置</b>的那个库——接口不接受在请求里指定目标，
            否则全新部署时它对外公开就成了内网扫描器与 MySQL 凭据爆破口。
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block font-medium">主机地址</span>
              <input
                type="text"
                value={form.mysqlHost}
                onChange={(e) => setForm((p) => ({ ...p, mysqlHost: e.target.value }))}
                className={INPUT_CLASS}
                placeholder="127.0.0.1"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">端口</span>
              <input
                type="number"
                min={1}
                max={65535}
                value={form.mysqlPort}
                onChange={(e) => setForm((p) => ({ ...p, mysqlPort: Number(e.target.value) }))}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">数据库名</span>
              <input
                type="text"
                value={form.mysqlDatabase}
                onChange={(e) => setForm((p) => ({ ...p, mysqlDatabase: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">用户名</span>
              <input
                type="text"
                value={form.mysqlUser}
                onChange={(e) => setForm((p) => ({ ...p, mysqlUser: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">密码</span>
              <input
                type="password"
                value={form.mysqlPassword}
                onChange={(e) => setForm((p) => ({ ...p, mysqlPassword: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-gray-700">
              <input
                type="checkbox"
                checked={form.initMysqlSchema}
                onChange={(e) => setForm((p) => ({ ...p, initMysqlSchema: e.target.checked }))}
              />
              测试连接时自动执行 schema.mysql.sql 建表
            </label>
            <button
              type="button"
              onClick={() => void testMysql()}
              disabled={dbBusy}
              className={cn(
                'rounded border border-season-border bg-season-surface px-3 py-1.5 text-xs font-medium transition hover:border-season-accent disabled:opacity-60',
                FOCUS_RING,
              )}
            >
              {dbBusy ? '测试中…' : '测试 MySQL 连接'}
            </button>
          </div>
          {dbStatus && (
            <p className="rounded border border-holiday-yi/40 bg-holiday-yi/10 px-3 py-2 text-xs text-holiday-yi">
              {dbStatus}
            </p>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">管理员用户名</span>
            <input
              type="text"
              required
              minLength={2}
              value={form.username}
              onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">管理员邮箱</span>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className={INPUT_CLASS}
              placeholder="admin@example.com"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">管理员密码</span>
          <input
            type="password"
            required
            minLength={8}
            value={form.password}
            onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
            className={INPUT_CLASS}
            placeholder="至少 8 位"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">站点名称</span>
            <input
              type="text"
              required
              value={form.siteName}
              onChange={(e) => setForm((p) => ({ ...p, siteName: e.target.value }))}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">抓取白名单主机</span>
            <input
              type="text"
              value={form.proxyAllowHosts}
              onChange={(e) => setForm((p) => ({ ...p, proxyAllowHosts: e.target.value }))}
              className={INPUT_CLASS}
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">站点简介</span>
          <input
            type="text"
            value={form.siteDescription}
            onChange={(e) => setForm((p) => ({ ...p, siteDescription: e.target.value }))}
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
              value={form.anonymousRateLimit}
              onChange={(e) =>
                setForm((p) => ({ ...p, anonymousRateLimit: Number(e.target.value) }))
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
              value={form.keyedRateLimit}
              onChange={(e) =>
                setForm((p) => ({ ...p, keyedRateLimit: Number(e.target.value) }))
              }
              className={INPUT_CLASS}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.allowRegistration}
              onChange={(e) => setForm((p) => ({ ...p, allowRegistration: e.target.checked }))}
            />
            允许公开注册
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.requireTokenForMcp}
              onChange={(e) => setForm((p) => ({ ...p, requireTokenForMcp: e.target.checked }))}
            />
            MCP 启用 Token 审批门禁
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.govCnEnabled}
              onChange={(e) => setForm((p) => ({ ...p, govCnEnabled: e.target.checked }))}
            />
            启用 gov.cn 自动抓取
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className={cn(
            'w-full rounded bg-holiday-legal px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
            FOCUS_RING,
          )}
        >
          {busy ? '初始化中…' : '完成初始化并进入首页'}
        </button>
      </form>
    </section>
  );
}
