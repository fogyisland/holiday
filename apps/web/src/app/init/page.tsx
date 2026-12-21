import type { Metadata } from 'next';
import { SystemInitForm } from '@/components/admin/SystemInitForm';

export const metadata: Metadata = {
  title: '系统初始化',
  description: '创建首个管理员账号并完成站点基础配置、MCP 门禁、限流与数据抓取初始化。',
};

export default function InitPage() {
  return (
    <div className="mx-auto max-w-4xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">系统初始化</h1>
      <p className="mb-6 text-sm text-gray-600">
        首次部署请在此创建管理员账号并完成初始系统参数设置（可选测试 MySQL 连接）。生产默认使用 MySQL（配置 MYSQL_URL / MYSQL_HOST）；未配置或显式 DB_BACKEND=sqlite 时回退 SQLite。
      </p>
      <SystemInitForm />
    </div>
  );
}
