import { redirect } from 'next/navigation';

/**
 * `/settings` → `/scraping`。
 *
 * 页面原名「假日设置」，改成「数据抓取设置」后路径也跟着改；
 * 保留这个 302 是为了不打断已经分享出去的旧链接。
 */
export default function SettingsRedirectPage() {
  redirect('/scraping');
}
