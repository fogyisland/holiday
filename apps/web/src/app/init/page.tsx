import type { Metadata } from 'next';
import { SystemInitForm } from '@/components/admin/SystemInitForm';

export const metadata: Metadata = {
  title: '系统初始化',
  description: '首次部署四步初始化向导：数据库连接验证、管理员账户、网站名称与完整种子数据写入。',
};

// 初始化状态与前端脚本版本都随部署变化，禁止静态预渲染 / 长期缓存，
// 否则代理或浏览器会一直拿到旧版初始化页面。
export const dynamic = 'force-dynamic';

export default function InitPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <SystemInitForm />
    </div>
  );
}
