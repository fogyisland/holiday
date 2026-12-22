'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { PublicUser } from '@holiday/shared';

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

const STEPS = [
  { id: 1, label: '数据库', desc: '连接验证并写入 .env' },
  { id: 2, label: '管理员', desc: '创建首个管理员账户' },
  { id: 3, label: '网站名称', desc: '设置站点显示名称' },
  { id: 4, label: '完整初始化', desc: '写入管理员、设置与种子数据' },
] as const;

interface InitEnvResponse {
  backend: 'mysql' | 'sqlite';
  mysql: {
    host: string;
    port: number;
    database: string;
    user: string;
    poolLimit: number;
    hasPassword: boolean;
    configured: boolean;
  };
  envFileName: string;
  envExists: boolean;
  exampleExists: boolean;
}

interface SeedReport {
  years: number[];
  days: number;
  almanac: number;
  horoscope: number;
  zodiacSigns: number;
  holidaysMeta: number;
  pensionBases: number;
  skippedYears: number[];
}

interface InitDone {
  user: PublicUser;
  seed?: SeedReport;
}

function StepBadge({ id }: { id: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-holiday-legal/10 text-xs font-bold text-holiday-legal"
    >
      {id}
    </span>
  );
}

export function SystemInitForm({
  onInitialized,
}: {
  /** 可选回调：在 /admin 内嵌时直接切换状态，不跳转。 */
  onInitialized?: (user: PublicUser) => void;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(!onInitialized);
  const [alreadyInitialized, setAlreadyInitialized] = useState(false);
  const [step, setStep] = useState(1);

  const [backend, setBackend] = useState<'mysql' | 'sqlite'>('mysql');
  const [mysql, setMysql] = useState({
    host: '127.0.0.1',
    port: '3306',
    database: 'holiday',
    user: 'root',
    password: '',
    poolLimit: '10',
  });
  const [mysqlHasPassword, setMysqlHasPassword] = useState(false);
  const [envFileName, setEnvFileName] = useState('.env');
  const [envSaving, setEnvSaving] = useState(false);
  const [envSaved, setEnvSaved] = useState(false);

  const [form, setForm] = useState({
    username: 'admin',
    email: '',
    password: '',
    confirmPassword: '',
    siteName: '节假日',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<InitDone | null>(null);

  useEffect(() => {
    if (onInitialized) return;
    let cancelled = false;
    async function load() {
      try {
        const statusRes = await fetch('/api/v1/system/status', { cache: 'no-store' });
        const statusBody = (await statusRes.json().catch(() => null)) as {
          data?: { initialized?: boolean };
        } | null;
        if (cancelled) return;
        if (statusBody?.data?.initialized) {
          setAlreadyInitialized(true);
          return;
        }
        const envRes = await fetch('/api/v1/system/init-env', { cache: 'no-store' });
        const envBody = (await envRes.json().catch(() => null)) as {
          data?: InitEnvResponse;
        } | null;
        if (cancelled) return;
        const data = envBody?.data;
        if (data) {
          setBackend(data.backend);
          setMysql({
            host: data.mysql.host,
            port: String(data.mysql.port),
            database: data.mysql.database,
            user: data.mysql.user,
            password: '',
            poolLimit: String(data.mysql.poolLimit),
          });
          setMysqlHasPassword(data.mysql.hasPassword);
          setEnvFileName(data.envFileName || '.env');
        }
      } catch {
        if (!cancelled) setError('读取初始化配置失败，请刷新页面重试');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    void load();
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

  // 第 4 页初始化完成后短暂展示结果，随后自动跳转到默认首页。
  useEffect(() => {
    if (!done || onInitialized) return;
    const timer = window.setTimeout(() => {
      router.replace('/');
      router.refresh();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [done, onInitialized, router]);

  /** 第 1 页：连接数据库并验证，通过后写入 .env 并切换数据库。 */
  async function saveDatabase(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (backend === 'mysql') {
      const port = Number(mysql.port);
      const poolLimit = Number(mysql.poolLimit);
      if (!mysql.host.trim()) {
        setError('请填写数据库主机地址');
        return;
      }
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        setError('端口必须是 1-65535 的整数');
        return;
      }
      if (!mysql.database.trim() || !mysql.user.trim()) {
        setError('请填写数据库名与用户名');
        return;
      }
      if (!Number.isInteger(poolLimit) || poolLimit < 1 || poolLimit > 1000) {
        setError('连接池大小必须是 1-1000 的整数');
        return;
      }
    }
    setEnvSaving(true);
    try {
      const payload =
        backend === 'mysql'
          ? {
              backend,
              mysql: {
                host: mysql.host.trim(),
                port: Number(mysql.port),
                database: mysql.database.trim(),
                user: mysql.user.trim(),
                password: mysql.password || undefined,
                poolLimit: Number(mysql.poolLimit),
              },
            }
          : { backend: 'sqlite' };
      const res = await fetch('/api/v1/system/init-env', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { backend?: 'mysql' | 'sqlite'; mysql?: InitEnvResponse['mysql'] };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `数据库验证失败（${res.status}）`);
      }
      if (body.data.mysql) {
        setMysql((prev) => ({
          ...prev,
          host: body.data?.mysql?.host ?? prev.host,
          port: String(body.data?.mysql?.port ?? prev.port),
          database: body.data?.mysql?.database ?? prev.database,
          user: body.data?.mysql?.user ?? prev.user,
          poolLimit: String(body.data?.mysql?.poolLimit ?? prev.poolLimit),
          password: '',
        }));
        setMysqlHasPassword(body.data.mysql.hasPassword);
      }
      setEnvSaved(true);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : '数据库验证失败');
    } finally {
      setEnvSaving(false);
    }
  }

  /** 第 2 页：校验管理员账户后进入第 3 页。 */
  function submitAdmin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const username = form.username.trim();
    const email = form.email.trim();
    if (username.length < 2) {
      setError('管理员用户名至少 2 个字符');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('请输入有效的管理员邮箱');
      return;
    }
    if (form.password.length < 8) {
      setError('管理员密码至少 8 位');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }
    setStep(3);
  }

  /** 第 3 页：填写网站名称后进入第 4 页。 */
  function submitSite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!form.siteName.trim()) {
      setError('请填写网站名称');
      return;
    }
    setStep(4);
  }

  /** 第 4 页：创建管理员、保存设置并写入全部种子数据。 */
  async function completeInit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/system/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          siteName: form.siteName.trim(),
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { user?: PublicUser; seed?: SeedReport };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data?.user) {
        throw new Error(body?.error?.message ?? `初始化失败（${res.status}）`);
      }
      if (onInitialized) {
        onInitialized(body.data.user);
        return;
      }
      setDone({ user: body.data.user, seed: body.data.seed });
    } catch (err) {
      setError(err instanceof Error ? err.message : '初始化失败');
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-season-border bg-season-surface p-6 text-center text-sm text-gray-600 shadow-sm">
        正在检查系统初始化状态…
      </div>
    );
  }

  if (alreadyInitialized) {
    return (
      <section className="mx-auto max-w-lg rounded-xl border border-season-border bg-season-surface p-6 shadow-sm">
        <h2 className="text-lg font-bold">系统已完成初始化</h2>
        <p className="mt-2 text-sm text-gray-700">初始化向导已锁定，正在自动跳转到首页…</p>
      </section>
    );
  }

  if (done) {
    const seed = done.seed;
    const stats: Array<[string, string]> = [
      ['管理员账号', `${done.user.username}（${done.user.email}）`],
      ['网站名称', form.siteName.trim()],
      ['数据库后端', backend === 'mysql' ? 'MySQL' : 'SQLite'],
    ];
    if (seed) {
      stats.push(
        ['种子年份', seed.years.length > 0 ? seed.years.join('、') : '无'],
        ['法定节假日', `${seed.days} 天`],
        ['黄历数据', `${seed.almanac} 天`],
        ['星座运势', `${seed.horoscope} 条`],
        ['星座 / 节日元数据 / 计发基数', `${seed.zodiacSigns} / ${seed.holidaysMeta} / ${seed.pensionBases} 条`],
      );
      if (seed.skippedYears.length > 0) {
        stats.push(['已保留原数据的年份', seed.skippedYears.join('、')]);
      }
    }
    return (
      <div className="mx-auto max-w-2xl">
        <section className="rounded-xl border border-season-border bg-season-surface p-6 shadow-sm sm:p-8">
          <div className="text-center">
            <span
              aria-hidden="true"
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-holiday-yi/10 text-2xl font-bold text-holiday-yi"
            >
              ✓
            </span>
            <h2 className="mt-4 text-2xl font-bold">初始化完成</h2>
            <p className="mt-2 text-sm text-gray-600">
              管理员账号、网站设置与全部种子数据已写入数据库，
              <code>{envFileName}</code> 已写入 <code>is_initialized=true</code>。
            </p>
            <p className="mt-1 text-xs text-gray-600">初始化完成，正在自动跳转到站点首页…</p>
          </div>
          <dl className="mt-6 grid gap-2 rounded-lg border border-season-border bg-season-bg/50 p-4 text-sm sm:grid-cols-2">
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-2">
                <dt className="text-gray-600">{label}</dt>
                <dd className="font-medium text-gray-800">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className={cn(
                'rounded border border-season-border px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-season-accent',
                FOCUS_RING,
              )}
            >
              访问站点首页
            </Link>
            <Link
              href="/admin"
              className={cn(
                'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
                FOCUS_RING,
              )}
            >
              进入管理后台
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center justify-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-holiday-legal text-base font-bold text-white"
        >
          假
        </span>
        <div>
          <h1 className="text-lg font-bold leading-6 text-season-text">节假日 · 系统初始化</h1>
          <p className="text-xs leading-4 text-gray-600">四步完成数据库配置、管理员创建、站点命名与种子数据初始化</p>
        </div>
      </div>

      <ol className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="初始化步骤">
        {STEPS.map((item) => (
          <li
            key={item.id}
            aria-current={step === item.id ? 'step' : undefined}
            className={cn(
              'rounded-lg border px-3 py-2',
              step === item.id
                ? 'border-holiday-legal bg-holiday-legal/5'
                : step > item.id
                  ? 'border-holiday-yi/40 bg-holiday-yi/5'
                  : 'border-season-border bg-season-surface',
            )}
          >
            <p className="flex items-center gap-2 text-xs font-semibold text-season-text">
              <span
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-[11px]',
                  step === item.id
                    ? 'bg-holiday-legal text-white'
                    : step > item.id
                      ? 'bg-holiday-yi text-white'
                      : 'bg-season-bg text-gray-600',
                )}
              >
                {step > item.id ? '✓' : item.id}
              </span>
              {item.label}
            </p>
            <p className="mt-1 hidden text-[11px] text-gray-600 sm:block">{item.desc}</p>
          </li>
        ))}
      </ol>

      <section className="rounded-xl border border-season-border bg-season-surface p-6 shadow-sm">
        {step === 1 && (
          <form onSubmit={saveDatabase} className="space-y-5">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <StepBadge id={1} />
                连接数据库并验证
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                填写数据库连接信息并验证。MySQL 会先测试连接并初始化表结构，验证通过后才按{' '}
                <code>.env.example</code> 模板写入 <code>{envFileName}</code> 并切换到该数据库；
                验证失败不会修改现有配置。
              </p>
            </div>

            <div role="radiogroup" aria-label="数据库类型" className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                role="radio"
                aria-checked={backend === 'mysql'}
                onClick={() => setBackend('mysql')}
                className={cn(
                  'rounded-lg border px-4 py-3 text-left transition',
                  backend === 'mysql'
                    ? 'border-holiday-legal bg-holiday-legal/5'
                    : 'border-season-border hover:border-season-accent',
                  FOCUS_RING,
                )}
              >
                <p className="text-sm font-semibold text-season-text">MySQL</p>
                <p className="mt-0.5 text-xs text-gray-600">推荐用于正式部署 / 内网服务</p>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={backend === 'sqlite'}
                onClick={() => setBackend('sqlite')}
                className={cn(
                  'rounded-lg border px-4 py-3 text-left transition',
                  backend === 'sqlite'
                    ? 'border-holiday-legal bg-holiday-legal/5'
                    : 'border-season-border hover:border-season-accent',
                  FOCUS_RING,
                )}
              >
                <p className="text-sm font-semibold text-season-text">SQLite</p>
                <p className="mt-0.5 text-xs text-gray-600">本地文件数据库，零配置</p>
              </button>
            </div>

            {backend === 'mysql' ? (
              <fieldset className="space-y-3 rounded-lg border border-season-border bg-season-bg/40 p-4">
                <legend className="px-1 text-sm font-semibold">MySQL 连接信息</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-sm sm:col-span-2">
                    <span className="mb-1 block font-medium">主机地址</span>
                    <input
                      type="text"
                      required
                      value={mysql.host}
                      onChange={(e) => setMysql((p) => ({ ...p, host: e.target.value }))}
                      className={INPUT_CLASS}
                      placeholder="127.0.0.1"
                      autoComplete="off"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">端口</span>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={mysql.port}
                      onChange={(e) => setMysql((p) => ({ ...p, port: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">数据库名</span>
                    <input
                      type="text"
                      required
                      value={mysql.database}
                      onChange={(e) => setMysql((p) => ({ ...p, database: e.target.value }))}
                      className={INPUT_CLASS}
                      placeholder="holiday"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">用户名</span>
                    <input
                      type="text"
                      required
                      value={mysql.user}
                      onChange={(e) => setMysql((p) => ({ ...p, user: e.target.value }))}
                      className={INPUT_CLASS}
                      placeholder="root"
                      autoComplete="off"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">密码</span>
                    <input
                      type="password"
                      value={mysql.password}
                      onChange={(e) => setMysql((p) => ({ ...p, password: e.target.value }))}
                      className={INPUT_CLASS}
                      placeholder={mysqlHasPassword ? '已配置，留空保持不变' : '数据库密码'}
                      autoComplete="new-password"
                    />
                  </label>
                </div>
                <label className="block max-w-[12rem] text-sm">
                  <span className="mb-1 block font-medium">连接池大小</span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={mysql.poolLimit}
                    onChange={(e) => setMysql((p) => ({ ...p, poolLimit: e.target.value }))}
                    className={INPUT_CLASS}
                  />
                </label>
              </fieldset>
            ) : (
              <p className="rounded-lg border border-season-border bg-season-bg/40 p-4 text-xs text-gray-700">
                选择 SQLite 时，会在 <code>{envFileName}</code> 中写入{' '}
                <code>DB_BACKEND=sqlite</code>，数据保存在服务器本地{' '}
                <code>data/holiday.db</code>，无需数据库服务。
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-gray-600">
                {envSaved ? '数据库配置已写入 .env' : '验证通过后自动写入 .env 并进入下一步'}
              </span>
              <button
                type="submit"
                disabled={envSaving}
                className={cn(
                  'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
                  FOCUS_RING,
                )}
              >
                {envSaving ? '正在验证数据库…' : '验证连接并写入 .env，下一步'}
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitAdmin} className="space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <StepBadge id={2} />
                创建管理员账户
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                这是站点的首个管理员账号，初始化完成后即可用它登录管理后台。
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">管理员用户名</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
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
                  maxLength={120}
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  className={INPUT_CLASS}
                  placeholder="admin@example.com"
                />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">管理员密码</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  className={INPUT_CLASS}
                  placeholder="至少 8 位"
                  autoComplete="new-password"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">确认密码</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.confirmPassword}
                  onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  className={INPUT_CLASS}
                  placeholder="再次输入密码"
                  autoComplete="new-password"
                />
              </label>
            </div>
            {error && (
              <p
                role="alert"
                className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
                className={cn(
                  'rounded border border-season-border px-4 py-2 text-sm text-gray-700 transition hover:border-season-accent',
                  FOCUS_RING,
                )}
              >
                上一步
              </button>
              <button
                type="submit"
                className={cn(
                  'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90',
                  FOCUS_RING,
                )}
              >
                下一步
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={submitSite} className="space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <StepBadge id={3} />
                设置网站名称
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                网站名称会显示在页面标题、站点信息等位置，初始化完成后可在后台「系统设置」中修改。
              </p>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">网站名称</span>
              <input
                type="text"
                required
                maxLength={60}
                value={form.siteName}
                onChange={(e) => setForm((p) => ({ ...p, siteName: e.target.value }))}
                className={INPUT_CLASS}
                placeholder="例如：节假日"
              />
            </label>
            {error && (
              <p
                role="alert"
                className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
                className={cn(
                  'rounded border border-season-border px-4 py-2 text-sm text-gray-700 transition hover:border-season-accent',
                  FOCUS_RING,
                )}
              >
                上一步
              </button>
              <button
                type="submit"
                className={cn(
                  'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90',
                  FOCUS_RING,
                )}
              >
                下一步
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <StepBadge id={4} />
                执行完整初始化
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                确认以下信息后开始初始化：创建管理员、保存站点设置、写入基础种子数据，并在{' '}
                <code>{envFileName}</code> 中写入 <code>is_initialized=true</code>。
              </p>
            </div>

            <dl className="grid gap-2 rounded-lg border border-season-border bg-season-bg/40 p-4 text-sm sm:grid-cols-2">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-gray-600">数据库后端</dt>
                <dd className="font-medium text-gray-800">
                  {backend === 'mysql' ? 'MySQL' : 'SQLite'}
                </dd>
              </div>
              {backend === 'mysql' && (
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-gray-600">数据库地址</dt>
                  <dd className="font-mono text-xs text-gray-800">
                    {mysql.host}:{mysql.port}/{mysql.database}
                  </dd>
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-gray-600">管理员账号</dt>
                <dd className="font-medium text-gray-800">
                  {form.username.trim()}（{form.email.trim()}）
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-gray-600">网站名称</dt>
                <dd className="font-medium text-gray-800">{form.siteName.trim()}</dd>
              </div>
            </dl>

            <div className="rounded-lg border border-season-border bg-season-bg/40 p-4 text-xs text-gray-700">
              <p className="font-semibold text-season-text">将写入数据库的种子内容</p>
              <ul className="mt-2 space-y-1">
                <li>· 管理员账号与站点基础设置</li>
                <li>· 法定节假日 / 调休安排（当年及相邻年份，已有官方数据不覆盖）</li>
                <li>· 黄历数据（缺失日期自动补齐）</li>
                <li>· 12 星座每日运势</li>
                <li>· 静态种子：星座信息、节日元数据、各省养老金计发基数</li>
              </ul>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setStep(3);
                }}
                className={cn(
                  'rounded border border-season-border px-4 py-2 text-sm text-gray-700 transition hover:border-season-accent disabled:opacity-60',
                  FOCUS_RING,
                )}
              >
                上一步
              </button>
              <button
                type="button"
                onClick={() => void completeInit()}
                disabled={busy}
                className={cn(
                  'rounded bg-holiday-legal px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
                  FOCUS_RING,
                )}
              >
                {busy ? '正在初始化并写入种子数据…' : '开始初始化'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
