'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AuditLog } from '@holiday/shared';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { AdminError, AdminLoading, AdminTable, Pagination, Th, adminFetch } from '../adminUi';

const PAGE_SIZE = 50;

const INPUT_CLASS = cn(
  'rounded border border-season-border bg-season-surface px-2.5 py-1.5 text-sm text-season-text',
  FOCUS_RING,
);

/**
 * 操作日志（审计）。
 *
 * 平台标配的「审计日志」要能做的事：
 * 1. **按条件查**——动作、操作人、时间段；
 * 2. **能翻页**——出事时要看的不只是最近 50 条；
 * 3. **能带走**——导出 CSV 交给外部做进一步分析。
 */
export function AuditTab() {
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState({ action: '', actor: '', from: '', to: '' });
  const [page, setPage] = useState(0);

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (applied.action) params.set('action', applied.action);
      if (applied.actor) params.set('actor', applied.actor);
      if (applied.from) params.set('from', applied.from);
      if (applied.to) params.set('to', applied.to);
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(page * PAGE_SIZE));
      const body = await adminFetch<{ logs: AuditLog[]; total: number }>(
        `/api/v1/admin/audit-logs?${params.toString()}`,
      );
      setLogs(body.logs);
      setTotal(body.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取操作日志失败');
    } finally {
      setLoading(false);
    }
  }, [applied, page]);

  useEffect(() => {
    void load();
  }, [load]);

  function exportCsv() {
    const header = ['时间', '操作人', '动作', '对象', '详情'];
    const rows = logs.map((l) => [
      l.createdAt,
      l.actorName ?? '',
      l.action,
      l.targetType ? `${l.targetType}:${l.targetId ?? ''}` : '',
      (l.detail ?? '').replace(/\s+/g, ' '),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    // BOM 让 Excel 正确识别 UTF-8
    const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="rounded-lg border border-season-border bg-season-surface p-5">
      <h2 className="mb-1 text-lg font-bold">操作日志</h2>
      <p className="mb-4 text-xs text-gray-600">
        后台操作与关键事件的审计记录：可按动作、操作人、时间段筛选，支持分页与导出 CSV。
      </p>

      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setApplied({ action: action.trim(), actor: actor.trim(), from, to });
        }}
      >
        <label className="text-xs">
          <span className="mb-1 block text-gray-600">动作</span>
          <input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="如 user.status"
            className={cn(INPUT_CLASS, 'w-40')}
          />
        </label>
        <label className="text-xs">
          <span className="mb-1 block text-gray-600">操作人</span>
          <input
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="用户名"
            className={cn(INPUT_CLASS, 'w-36')}
          />
        </label>
        <label className="text-xs">
          <span className="mb-1 block text-gray-600">起始日期</span>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="text-xs">
          <span className="mb-1 block text-gray-600">结束日期</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <button
          type="submit"
          className={cn(
            'rounded bg-holiday-legal px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          筛选
        </button>
        <button
          type="button"
          onClick={exportCsv}
          disabled={logs.length === 0}
          className={cn(
            'rounded border border-season-border bg-season-surface px-3 py-1.5 text-xs disabled:opacity-40',
            FOCUS_RING,
          )}
        >
          导出本页 CSV
        </button>
      </form>

      <AdminError message={error} />

      {loading ? (
        <AdminLoading text="正在加载操作日志…" />
      ) : (
        <>
          <AdminTable minWidth="52rem">
            <thead className="text-xs text-gray-600">
              <tr>
                <Th>时间</Th>
                <Th>操作人</Th>
                <Th>动作</Th>
                <Th>对象</Th>
                <Th>详情</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-t border-season-border">
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">{log.createdAt}</td>
                  <td className="py-2 pr-3 text-xs">{log.actorName || 'system'}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{log.action}</td>
                  <td className="py-2 pr-3 font-mono text-xs text-gray-600">
                    {log.targetType ? `${log.targetType}${log.targetId ? `:${log.targetId}` : ''}` : '—'}
                  </td>
                  <td className="py-2 text-xs text-gray-700">{log.detail || '—'}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-3 text-sm text-gray-600">
                    没有匹配的日志。
                  </td>
                </tr>
              )}
            </tbody>
          </AdminTable>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </>
      )}
    </section>
  );
}
