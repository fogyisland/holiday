import type { Metadata } from 'next';
import { AdminConsole } from '@/components/admin/AdminConsole';

export const metadata: Metadata = {
  title: '管理后台',
  description: '系统初始化、数据抓取设置、MCP/API Token 审批与用户/系统管理。',
};

export default function AdminPage() {
  return <AdminConsole />;
}
