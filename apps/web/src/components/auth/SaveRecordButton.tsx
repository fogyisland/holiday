'use client';

import { useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import type { UserRecordKind } from '@holiday/shared';

export function SaveRecordButton({
  kind,
  title,
  input,
  result,
}: {
  kind: UserRecordKind;
  title: string;
  input: unknown;
  result: unknown;
}) {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setNeedLogin(false);
    setSaved(false);
    try {
      const res = await fetch('/api/v1/me/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, title, input, result }),
      });
      if (res.status === 401) {
        setNeedLogin(true);
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        throw new Error(body?.error?.message ?? '保存失败');
      }
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        onClick={() => void save()}
        disabled={busy}
        className={cn(
          'rounded border border-season-border bg-season-surface px-3 py-1.5 font-medium text-gray-800 transition hover:border-season-accent disabled:opacity-60',
          FOCUS_RING,
        )}
      >
        {busy ? '保存中…' : '保存到个人中心'}
      </button>
      {saved && (
        <span className="text-holiday-yi">
          已保存，可前往{' '}
          <Link href="/dashboard" className="underline">
            个人中心
          </Link>{' '}
          查看
        </span>
      )}
      {needLogin && (
        <span className="text-holiday-legal">
          请先{' '}
          <Link href="/login" className="font-semibold underline">
            登录
          </Link>{' '}
          后保存查询记录
        </span>
      )}
      {error && <span className="text-holiday-legal">{error}</span>}
    </div>
  );
}
