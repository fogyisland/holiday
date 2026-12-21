'use client';

import { useState } from 'react';
import Link from 'next/link';
import { clearCurrentUserCache } from '@/lib/authClient';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

export function LoginForm({ redirectTo = '/dashboard' }: { redirectTo?: string }) {
  const router = useRouter();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { user?: { role: string } };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data?.user) {
        throw new Error(body?.error?.message ?? `登录失败（${res.status}）`);
      }
      const next = body.data.user.role === 'admin' && redirectTo === '/admin' ? '/admin' : redirectTo;
      // 登录态变了，清掉单例缓存，否则顶栏还显示「登录 | 注册」。
      clearCurrentUserCache();
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">用户名或邮箱</span>
        <input
          type="text"
          required
          autoComplete="username"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          className={INPUT_CLASS}
          placeholder="请输入用户名或邮箱"
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">密码</span>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={INPUT_CLASS}
          placeholder="请输入密码"
        />
      </label>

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
        {busy ? '登录中…' : '登录'}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
        <span>
          还没有账号？{' '}
          <Link href="/register" className="font-medium text-holiday-legal underline">
            免费注册
          </Link>
        </span>
        <Link href="/init" className="underline hover:text-holiday-legal">
          系统初始化（/init）
        </Link>
      </div>
    </form>
  );
}
