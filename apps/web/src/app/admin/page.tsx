import type { Metadata } from 'next';
import { AdminConsole } from '@/components/admin/AdminConsole';

export const metadata: Metadata = {
  title: '后台管理',
  description: '系统初始化、数据抓取设置、MCP/API Token 审批制管理、用户与系统参数设置。',
};

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-6xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">后台管理</h1>
      <p className="mb-6 text-sm text-gray-600">
        管理数据抓取、MCP / API Token 审批流程、注册用户、系统参数与操作审计。生产默认使用 MySQL（配置 MYSQL_URL / MYSQL_HOST）；未配置或显式 DB_BACKEND=sqlite 时回退 SQLite。
      </p>
      <AdminConsole />
    </div>
  );
}
