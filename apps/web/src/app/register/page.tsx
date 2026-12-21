import type { Metadata } from 'next';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = {
  title: '注册',
  description: '注册账号后可提交 MCP 与 API Token 申请、查看审批状态并管理个人密钥。',
};

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md p-4 py-12">
      <h1 className="mb-2 text-3xl font-bold">注册账号</h1>
      <p className="mb-6 text-sm text-gray-600">
        创建账号后即可提交 MCP / API Token 申请并跟踪审批进度。
      </p>
      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <RegisterForm />
      </div>
    </div>
  );
}
