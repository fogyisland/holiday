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

export function RegisterForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) {
      setError('两次输入的密码不一致');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { user?: { role: string } };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data?.user) {
        throw new Error(body?.error?.message ?? `注册失败（${res.status}）`);
      }
      // 登录态变了，清掉单例缓存，否则顶栏还显示「登录 | 注册」。
      clearCurrentUserCache();
      router.push(body.data.user.role === 'admin' ? '/admin' : '/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">用户名</span>
        <input
          type="text"
          required
          minLength={2}
          maxLength={40}
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className={INPUT_CLASS}
          placeholder="2–40 位字符"
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">邮箱</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={INPUT_CLASS}
          placeholder="name@example.com"
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">密码</span>
        <input
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={INPUT_CLASS}
          placeholder="至少 6 位"
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">确认密码</span>
        <input
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={INPUT_CLASS}
          placeholder="再次输入密码"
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
        {busy ? '注册中…' : '创建账号'}
      </button>

      <p className="text-center text-xs text-gray-600">
        已有账号？{' '}
        <Link href="/login" className="font-medium text-holiday-legal underline">
          直接登录
        </Link>
      </p>
    </form>
  );
}
