import type { Metadata } from 'next';
import { SystemInitForm } from '@/components/admin/SystemInitForm';

export const metadata: Metadata = {
  title: '系统初始化',
  description: '首次部署四步初始化向导：数据库连接验证、管理员账户、网站名称与完整种子数据写入。',
};

export default function InitPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <SystemInitForm />
    </div>
  );
}
