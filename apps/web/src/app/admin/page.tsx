import type { Metadata } from 'next';
import { AdminConsole } from '@/components/admin/AdminConsole';

export const metadata: Metadata = {
  title: '管理后台',
  description: '系统初始化、数据抓取设置、MCP/API Token 审批与用户/系统管理。',
};

// 后台页面禁止静态预渲染 / 长期缓存，确保每次部署后浏览器拿到最新的管理端界面。
export const dynamic = 'force-dynamic';

export default function AdminPage() {
  return <AdminConsole />;
}
