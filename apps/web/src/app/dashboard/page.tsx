import type { Metadata } from 'next';
import { UserDashboard } from '@/components/dashboard/UserDashboard';

export const metadata: Metadata = {
  title: '用户中心',
  description: '管理你的 MCP 与 API Token 申请记录、审批状态及已签发密钥。',
};

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl p-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">用户中心</h1>
      <p className="mb-6 text-sm text-gray-600">
        提交 MCP 与 API Token 审批申请、跟踪审批进度，并管理你已获批的密钥。
      </p>
      <UserDashboard />
    </div>
  );
}
