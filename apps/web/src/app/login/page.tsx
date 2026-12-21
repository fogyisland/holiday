import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: '登录',
  description: '登录以管理 MCP 与 API Token 申请、查看审批状态或进入后台管理。',
};

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md p-4 py-12">
      <h1 className="mb-2 text-3xl font-bold">登录</h1>
      <p className="mb-6 text-sm text-gray-600">
        匿名访客可直接使用万年历、节假日、黄历、星座等工具；登录后可申请 MCP / API Token 或进入后台管理。
      </p>
      <div className="rounded-lg border border-season-border bg-season-surface p-6">
        <LoginForm />
      </div>
    </div>
  );
}
