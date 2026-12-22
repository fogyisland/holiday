'use client';

import { useCallback, useEffect, useState } from 'react';
import { AdminError, AdminLoading, adminFetch } from '../adminUi';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

interface EnvField {
  key: string;
  group: 'database' | 'server' | 'security' | 'status';
  label: string;
  type: 'text' | 'password' | 'number' | 'select';
  secret?: boolean;
  editable: boolean;
  hint?: string;
  options?: string[];
  value: string;
  hasValue: boolean;
}

interface EnvConfigView {
  envFileName: string;
  exampleFileName: string;
  envExists: boolean;
  exampleExists: boolean;
  initialized: boolean;
  fields: EnvField[];
}

interface SaveResult {
  changedKeys: string[];
  restartRequired: boolean;
  view: EnvConfigView;
  message: string;
}

const GROUP_TITLES: Record<EnvField['group'], string> = {
  database: '数据库',
  server: '服务与站点',
  security: '安全与访问',
  status: '状态',
};

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

/**
 * 环境配置（`.env` 管理）。
 *
 * 按仓库根目录 `.env.example` 模板生成 `.env`：
 * - 字段顺序与模板一致，模板注释会被完整保留；
 * - 密钥类字段只显示「是否已配置」，留空提交表示保持原值；
 * - 保存后旧 `.env` 自动备份为 `.env.bak`，部分配置需重启服务生效。
 */
export function EnvConfigTab() {
  const [view, setView] = useState<EnvConfigView | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const applyView = useCallback((next: EnvConfigView) => {
    setView(next);
    const nextValues: Record<string, string> = {};
    for (const field of next.fields) {
      nextValues[field.key] = field.value;
    }
    setValues(nextValues);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<EnvConfigView>('/api/v1/admin/env-config');
      applyView(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取环境配置失败');
    } finally {
      setLoading(false);
    }
  }, [applyView]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!view) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const payload: Record<string, string> = {};
      for (const field of view.fields) {
        if (!field.editable) continue;
        payload[field.key] = values[field.key] ?? '';
      }
      const result = await adminFetch<SaveResult>('/api/v1/admin/env-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: payload }),
      });
      applyView(result.view);
      const changed = result.changedKeys.length > 0 ? `变更项：${result.changedKeys.join('、')}` : '无变更';
      setMessage(`${result.message}（${changed}）`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存环境配置失败');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <AdminLoading text="正在读取环境配置…" />;
  if (!view) {
    return (
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="mb-3 text-lg font-bold">环境配置</h2>
        <AdminError message={error ?? '读取环境配置失败'} />
      </section>
    );
  }

  const groups = Array.from(new Set(view.fields.map((field) => field.group)));

  return (
    <section className="rounded-lg border border-season-border bg-season-surface p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">环境配置（.env）</h2>
          <p className="mt-1 text-xs text-gray-600">
            参照 <code>{view.exampleFileName}</code> 模板生成 <code>{view.envFileName}</code>
            ：保留模板注释与已有配置，已填写项自动取消注释，旧文件备份为{' '}
            <code>.env.bak</code>。保存后重启服务生效；修改 <code>SITE_URL</code> 后还需重新构建前端。
          </p>
          <p className="mt-1 text-xs text-gray-600">
            当前文件状态：{view.envFileName} {view.envExists ? '已存在' : '不存在'} ·{' '}
            {view.exampleFileName} {view.exampleExists ? '已存在' : '缺失'} · 初始化标记：
            {view.initialized ? '已完成初始化' : '未初始化'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className={cn(
            'rounded border border-season-border px-3 py-1.5 text-xs text-gray-700 transition hover:border-season-accent',
            FOCUS_RING,
          )}
        >
          重新读取
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {groups.map((group) => (
          <fieldset
            key={group}
            className="rounded-lg border border-season-border bg-season-bg/40 p-4"
          >
            <legend className="px-1 text-sm font-semibold text-season-text">
              {GROUP_TITLES[group]}
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {view.fields
                .filter((field) => field.group === group)
                .map((field) => {
                  const value = values[field.key] ?? '';
                  if (!field.editable) {
                    return (
                      <div
                        key={field.key}
                        className="rounded border border-season-border/70 bg-season-surface px-3 py-2 text-sm"
                      >
                        <p className="text-xs text-gray-600">{field.label}</p>
                        <p className="mt-0.5 font-mono text-xs text-gray-800">
                          {value === 'true' ? 'true（已完成初始化）' : 'false（未初始化）'}
                        </p>
                        {field.hint && <p className="mt-1 text-[11px] text-gray-600">{field.hint}</p>}
                      </div>
                    );
                  }
                  return (
                    <label key={field.key} className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">{field.label}</span>
                      {field.type === 'select' ? (
                        <select
                          value={value}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className={INPUT_CLASS}
                        >
                          {(field.options ?? []).map((option) => (
                            <option key={option} value={option}>
                              {option === '' ? '（未设置 / 默认）' : option}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={field.type === 'password' ? 'password' : 'text'}
                          inputMode={field.type === 'number' ? 'numeric' : undefined}
                          autoComplete={field.type === 'password' ? 'new-password' : 'off'}
                          value={value}
                          placeholder={
                            field.secret
                              ? field.hasValue
                                ? '已配置，留空保持不变'
                                : '未配置'
                              : undefined
                          }
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className={INPUT_CLASS}
                        />
                      )}
                      {field.hint && (
                        <span className="mt-1 block text-[11px] text-gray-600">{field.hint}</span>
                      )}
                    </label>
                  );
                })}
            </div>
          </fieldset>
        ))}

        {error && <AdminError message={error} />}
        {message && (
          <p className="rounded border border-holiday-yi/40 bg-holiday-yi/10 p-3 text-sm text-holiday-yi">
            {message}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className={cn(
              'rounded bg-holiday-legal px-5 py-2 text-sm font-semibold text-white transition hover:brightness-90 disabled:opacity-60',
              FOCUS_RING,
            )}
          >
            {saving ? '写入中…' : '按模板写入 .env'}
          </button>
          <span className="text-xs text-gray-600">
            保存只更新根目录 .env，不会提交到 Git。
          </span>
        </div>
      </form>
    </section>
  );
}
