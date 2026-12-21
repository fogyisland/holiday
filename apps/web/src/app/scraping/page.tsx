import { redirect } from 'next/navigation';

/**
 * `/scraping` → `/admin`。
 *
 * 数据抓取设置已统一收拢到需要管理员登录的后台管理系统中。
 */
export default function ScrapingRedirectPage() {
  redirect('/admin');
}
