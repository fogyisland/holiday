import { redirect } from 'next/navigation';

/**
 * `/pricing` → `/open-source`。
 *
 * 本站是免费开源项目，没有定价页。保留这个 302 是为了不打断
 * 已经分享出去的旧链接——直接 404 会让外部链接失效。
 */
export default function PricingRedirectPage() {
  redirect('/open-source');
}
