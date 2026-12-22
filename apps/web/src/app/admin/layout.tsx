import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '管理后台',
  description: '节假日站点独立管理后台：用户、Token、数据抓取与系统设置。',
  robots: { index: false, follow: false },
};

/**
 * 管理端独立配色：不跟随前台 24 节气换肤，固定为中性灰蓝，和前台站点明确区分。
 * 变量格式与 `globals.css` 的 `--season-*` 一致（R G B），供 Tailwind 的颜色 token 使用。
 */
const ADMIN_THEME_STYLE = {
  '--season-bg': '241 245 249',
  '--season-surface': '255 255 255',
  '--season-border': '226 232 240',
  '--season-accent': '37 99 235',
  '--season-text': '15 23 42',
  '--season-gradient-from': '#f8fafc',
  '--season-gradient-to': '#e2e8f0',
} as React.CSSProperties;

/**
 * 独立后台壳：仅提供管理端中性主题变量与全屏容器；
 * 具体的固定侧边栏 / 顶栏 / 登录状态壳由 AdminConsole 根据登录态渲染。
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="min-h-screen bg-season-bg text-season-text"
      style={ADMIN_THEME_STYLE}
      data-admin-shell="true"
    >
      {children}
    </div>
  );
}
