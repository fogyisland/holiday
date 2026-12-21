'use client';

import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 数据抓取设置。
 *
 * 管的是"本站的数据怎么从外面来"：
 * 1. **访问凭据**：后台接口需要 API Key；
 * 2. **可信来源**：法定节假日的权威出处，以及推算兜底的定位；
 * 3. **数据状态**：各年是公告收录还是规则推算；
 * 4. **从官网刷新**：检索 gov.cn → 抓取 → 解析 → 落库；
 * 5. **手工灌入**：服务器在境外抓不到官网时，粘贴公告原文；
 * 6. **代理**：供境外部署的采集服务器代抓白名单域名。
 *
 * API Key 只存在浏览器的 localStorage 里，不上报、不落库。
 */

interface YearStatus {
  year: number;
  days: number;
  source: 'official' | 'computed';
  officialDays: number;
  legalDays: number;
  observedOffDays: number;
  makeupWorkdays: number;
  sourceUrl: string | null;
}

const KEY_STORAGE = 'holiday.apiKey';

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

export function DataScrapingPanel() {
  /*
    `null` 表示「还没从 localStorage 读出来」，与「读出来了、确实没配 Key」
    是两种状态，必须分开：
    - 读到之前就发请求 → 拿空 Key 打后台接口 → 管理员先看到一条红色 401，
      等 Key 到位后 effect 重跑又自己消失，像出了故障；
    - 真的没配 Key → 401 是**该看**的反馈，提示先去填 Key。
    所以用 `null` 而不是 `''` 来表达「未知」。
  */
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [status, setStatus] = useState<YearStatus[]>([]);
  const [proxyHosts, setProxyHosts] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyYear, setBusyYear] = useState<number | null>(null);

  const [importYear, setImportYear] = useState(new Date().getFullYear());
  const [importText, setImportText] = useState('');
  const [importUrl, setImportUrl] = useState('');

  useEffect(() => {
    // localStorage 只存在于浏览器；SSR 阶段不碰它，首屏一律是 `null`，
    // 服务端与客户端渲染出同一个空输入框，不会出现 hydration 不一致。
    setApiKey(window.localStorage.getItem(KEY_STORAGE) ?? '');
  }, []);

  const headers = useCallback((): Record<string, string> => {
    const base: Record<string, string> = { 'Content-Type': 'application/json' };
    // `null` 时不带 Key 头——这个状态下也不会发出请求（见下面的 effect）。
    if (apiKey) base['X-API-Key'] = apiKey;
    return base;
  }, [apiKey]);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/admin/holiday-status', { headers: headers() });
      const body = (await res.json().catch(() => null)) as {
        data?: { years?: YearStatus[] };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `请求失败（${res.status}）`);
      }
      setStatus(body.data.years ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取状态失败');
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    // 等 Key 从 localStorage 读出来再发第一次请求：早一步就是拿空 Key
    // 打后台接口，换来的只是一条转瞬即逝的 401 报错。
    if (apiKey === null) return;
    void loadStatus();
  }, [apiKey, loadStatus]);

  // 代理白名单由服务端配置，需要管理员权限才能读（运维端点，不是公开数据）。
  // 同源请求会自动带上会话 Cookie，所以不需要（也不该）把 API Key 拼进来 ——
  // 依赖数组里放 `headers` 会导致管理员每敲一个字符就重发一次请求。
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/proxy/hosts', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body: { data?: { hosts?: string[] } }) => {
        if (!cancelled && body.data?.hosts) setProxyHosts(body.data.hosts);
      })
      .catch(() => {
        if (!cancelled) setProxyHosts([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refresh(year: number): Promise<void> {
    setBusyYear(year);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/v1/admin/holiday-refresh', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ year }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { sourceUrl?: string; daysWritten?: number };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `刷新失败（${res.status}）`);
      }
      setMessage(
        `${year} 年已刷新：写入 ${body.data.daysWritten} 天，来源 ${body.data.sourceUrl ?? '手工导入'}`,
      );
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : '刷新失败');
    } finally {
      setBusyYear(null);
    }
  }

  async function importNotice(): Promise<void> {
    setBusyYear(importYear);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/v1/admin/holiday-import', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          year: importYear,
          text: importText,
          sourceUrl: importUrl.trim() || undefined,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { daysWritten?: number; holidays?: unknown[] };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `导入失败（${res.status}）`);
      }
      setMessage(
        `${importYear} 年已导入：解析出 ${body.data.holidays?.length ?? 0} 段假期，写入 ${body.data.daysWritten} 天`,
      );
      setImportText('');
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败');
    } finally {
      setBusyYear(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* API Key */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="text-lg font-bold">访问凭据</h2>
        <p className="mt-1 text-sm text-gray-700">
          后台接口需要 API Key。Key 只保存在这台设备的浏览器里（localStorage），不会上传到服务器。
          自部署实例可在 <code>API_KEYS</code> 环境变量里自行配置。
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="block flex-1 text-sm">
            <span className="mb-1 block font-medium">API Key</span>
            <input
              type="password"
              value={apiKey ?? ''}
              onChange={(e) => {
                setApiKey(e.target.value);
                window.localStorage.setItem(KEY_STORAGE, e.target.value);
              }}
              className={INPUT_CLASS}
              placeholder="X-API-Key"
            />
          </label>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className={cn(
              'rounded border border-season-border px-4 py-2 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            刷新状态
          </button>
        </div>
      </section>

      {/* 可信来源 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="text-lg font-bold">可信来源</h2>
        <ul className="mt-2 space-y-1 text-sm text-gray-700">
          <li>
            <strong>法定节假日</strong>：国务院办公厅《关于X年部分节假日安排的通知》，
            通过中国政府网站检索接口按标题定位（公告 URL 里的编号无法从年份推算）。
          </li>
          <li>
            <strong>农历 / 干支 / 生肖 / 节气</strong>：lunar-javascript 按需计算。
          </li>
          <li>
            <strong>推算兜底</strong>：自研规则引擎，仅在公告未发布或抓取失败时使用，
            并在响应里标记 <code>source: computed</code>。
          </li>
        </ul>
      </section>

      {/* 状态与刷新 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="text-lg font-bold">抓取状态</h2>
        {loading ? (
          <p className="mt-2 text-sm text-gray-600">读取中…</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">年份</th>
                  <th scope="col" className="py-2 pr-3 font-medium">来源</th>
                  <th scope="col" className="py-2 pr-3 font-medium">法定 / 连休 / 补班</th>
                  <th scope="col" className="py-2 pr-3 font-medium">公告地址</th>
                  <th scope="col" className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {status.map((row) => (
                  <tr key={row.year} className="border-t border-season-border">
                    <td className="py-2 pr-3 font-mono">{row.year}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={cn(
                          'rounded px-2 py-0.5 text-xs font-semibold',
                          row.source === 'official'
                            ? 'bg-holiday-yi/10 text-holiday-yi'
                            : 'bg-season-bg text-gray-700',
                        )}
                      >
                        {row.source === 'official' ? '国务院公告' : '规则引擎推算'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-gray-700">
                      {row.legalDays} / {row.observedOffDays} / {row.makeupWorkdays}
                    </td>
                    <td className="py-2 pr-3">
                      {row.sourceUrl ? (
                        <a
                          href={row.sourceUrl}
                          className="underline hover:text-holiday-legal"
                          target="_blank"
                          rel="noreferrer"
                        >
                          查看公告
                        </a>
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => void refresh(row.year)}
                        disabled={busyYear !== null}
                        className={cn(
                          'rounded border border-season-border px-3 py-1 text-sm transition hover:border-season-accent disabled:opacity-60',
                          FOCUS_RING,
                        )}
                      >
                        {busyYear === row.year ? '抓取中…' : '重新抓取'}
                      </button>
                    </td>
                  </tr>
                ))}
                {status.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-3 text-sm text-gray-600">
                      还没有数据，先点「重新抓取」抓一次。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 手工灌入 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="text-lg font-bold">手工灌入公告原文</h2>
        <p className="mt-1 text-sm text-gray-700">
          服务器在境外抓不到官网时，把公告原文粘贴到这里。解析与叠加逻辑与自动抓取完全一致，
          少于 3 段假期会被拒绝，不会写坏数据。
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">年份</span>
            <input
              type="number"
              min={2000}
              max={2100}
              value={importYear}
              onChange={(e) => setImportYear(Number(e.target.value))}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">公告地址（选填）</span>
            <input
              type="url"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              className={INPUT_CLASS}
              placeholder="https://www.gov.cn/..."
            />
          </label>
        </div>
        <label className="mt-3 block text-sm">
          <span className="mb-1 block font-medium">公告原文</span>
          <textarea
            rows={8}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            className={INPUT_CLASS}
            placeholder="一、元旦：1月1日（周四）至3日（周六）放假调休，共3天。1月4日（周日）上班。…"
          />
        </label>
        <button
          type="button"
          onClick={() => void importNotice()}
          disabled={busyYear !== null || importText.trim().length < 20}
          className={cn(
            'mt-3 rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60',
            FOCUS_RING,
          )}
        >
          {busyYear === importYear ? '导入中…' : '解析并写入'}
        </button>
      </section>

      {/* 代理 */}
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="text-lg font-bold">代理（供境外部署抓取）</h2>
        <p className="mt-1 text-sm text-gray-700">
          采集服务器在境外时，直连 gov.cn 常常很慢或被限流。让本站代抓一次即可：{' '}
          <code>GET /api/v1/proxy?url=&lt;编码后的地址&gt;</code>，需带 API Key。
        </p>
        <p className="mt-2 text-sm text-gray-700">
          允许的目标主机（服务端 <code>PROXY_ALLOW_HOSTS</code> 配置）：
        </p>
        <p className="mt-1 flex flex-wrap gap-2 text-xs">
          {proxyHosts.length > 0 ? (
            proxyHosts.map((host) => (
              <span
                key={host}
                className="rounded bg-season-bg px-2 py-0.5 font-mono text-gray-800"
              >
                {host}
              </span>
            ))
          ) : (
            <span className="text-gray-600">读取中…</span>
          )}
        </p>
        <p className="mt-2 text-xs text-gray-600">
          目标解析到内网地址会被拒绝（防 SSRF），单响应上限 8MB、超时 20 秒。
        </p>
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
    </div>
  );
}
