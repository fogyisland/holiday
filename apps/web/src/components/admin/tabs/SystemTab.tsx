'use client';

import { useCallback, useEffect, useState } from 'react';
import { AdminError, AdminLoading, adminFetch } from '../adminUi';

interface SystemInfo {
  version: string;
  nodeVersion: string;
  platform: string;
  uptimeSeconds: number;
  startedAt: string;
  memory: { rssMb: number; heapUsedMb: number; heapTotalMb: number };
  database: { backend: string; users: number };
  limits: { anonymousRateLimit: number; keyedRateLimit: number; mcpRateLimit: number };
  features: {
    allowRegistration: boolean;
    requireTokenForMcp: boolean;
    maintenanceMode: boolean;
    govCnEnabled: boolean;
  };
  env: {
    port: string | null;
    host: string | null;
    trustProxy: string | null;
    apiKeysConfigured: boolean;
    cookieSecure: string;
    siteUrl: string | null;
  };
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d} 天 ${h} 小时`;
  if (h > 0) return `${h} 小时 ${m} 分钟`;
  return `${m} 分钟`;
}

/**
 * 系统信息。
 *
 * 平台标配的「系统状态」页：版本、运行时长、内存占用、数据库后端、
 * 当前生效的限流与开关、以及关键环境变量的**摘要**。
 *
 * 刻意不返回任何密钥（MYSQL_URL 的密码、API_KEYS 的内容都不出现）。
 */
export function SystemTab() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const body = await adminFetch<SystemInfo>('/api/v1/admin/system-info');
      setInfo(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取系统信息失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <AdminLoading text="正在读取系统信息…" />;
  if (error) {
    return (
      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <h2 className="mb-3 text-lg font-bold">系统信息</h2>
        <AdminError message={error} />
      </section>
    );
  }
  if (!info) return null;

  const groups: Array<{ title: string; rows: Array<[string, string]> }> = [
    {
      title: '运行时',
      rows: [
        ['版本', info.version],
        ['Node', info.nodeVersion],
        ['平台', info.platform],
        ['已运行', formatUptime(info.uptimeSeconds)],
        ['启动于', info.startedAt],
      ],
    },
    {
      title: '内存',
      rows: [
        ['常驻内存 (RSS)', `${info.memory.rssMb} MB`],
        ['堆使用中', `${info.memory.heapUsedMb} MB`],
        ['堆上限', `${info.memory.heapTotalMb} MB`],
      ],
    },
    {
      title: '数据库与限流',
      rows: [
        ['后端', info.database.backend === 'mysql' ? 'MySQL' : 'SQLite'],
        ['用户数', String(info.database.users)],
        ['匿名限流', `${info.limits.anonymousRateLimit} 次/分`],
        ['持 Token 限流', `${info.limits.keyedRateLimit} 次/分`],
        ['MCP 限流', `${info.limits.mcpRateLimit} 次/分`],
      ],
    },
    {
      title: '功能开关',
      rows: [
        ['允许公开注册', info.features.allowRegistration ? '开' : '关'],
        ['MCP Token 门禁', info.features.requireTokenForMcp ? '开' : '关'],
        ['维护模式', info.features.maintenanceMode ? '开' : '关'],
        ['gov.cn 自动抓取', info.features.govCnEnabled ? '开' : '关'],
      ],
    },
    {
      title: '环境变量（不含密钥）',
      rows: [
        ['PORT', info.env.port ?? '（未设置，取默认值）'],
        ['HOST', info.env.host ?? '（未设置，取默认值）'],
        ['TRUST_PROXY', info.env.trustProxy ?? '（未设置：不信任反代）'],
        ['API_KEYS', info.env.apiKeysConfigured ? '已配置' : '未配置'],
        ['COOKIE_SECURE', info.env.cookieSecure],
        ['SITE_URL', info.env.siteUrl ?? '（未设置：构建期兜底为 localhost）'],
      ],
    },
  ];

  return (
    <section className="rounded-lg border border-season-border bg-season-surface p-5">
      <h2 className="mb-1 text-lg font-bold">系统信息</h2>
      <p className="mb-4 text-xs text-gray-600">
        版本、运行时长、内存、数据库后端、当前生效的限流与开关。密钥类配置只显示「是否已配置」。
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <div key={g.title} className="rounded-lg border border-season-border p-4">
            <h3 className="mb-2 text-sm font-semibold">{g.title}</h3>
            <dl className="space-y-1.5 text-sm">
              {g.rows.map(([k, v]) => (
                <div key={k} className="flex flex-wrap justify-between gap-2">
                  <dt className="text-gray-600">{k}</dt>
                  <dd className="font-mono text-xs text-gray-800">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
