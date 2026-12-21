import Link from 'next/link';
import { COPYRIGHT_LINE, DATA_SOURCE_LINE, DISCLAIMER_PARAGRAPHS } from '@/lib/legal';
import { todayInShanghai } from '@/lib/date';
import { FOOTER_GROUPS } from '@/lib/commerce';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 站点页脚。
 *
 * 结构上分两段：
 * - 上半是**导航组**（产品 / 开发者 / 公司 / 法律）——商务站点的页脚是第二套导航，
 *   只放一行版权信息会让访客找不到「API 文档」「服务条款」这类入口；
 * - 下半是**法务文案**，直接取 `lib/legal.ts`，与 /about、/legal/* 共享同一份，
 *   任何 drift 都是合规 bug。
 */
export function Footer() {
  const year = Number(todayInShanghai().slice(0, 4));
  return (
    <footer className="border-t border-season-border bg-season-surface">
      <div className="mx-auto max-w-6xl p-6 text-sm text-gray-600">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-700">
                {group.title}
              </h2>
              <ul className="space-y-1">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className={`rounded hover:text-holiday-legal ${FOCUS_RING}`}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-6 border-t border-season-border pt-4">
          <p>{DISCLAIMER_PARAGRAPHS[0]}</p>
          <p>{DISCLAIMER_PARAGRAPHS[1]}</p>
          <p className="mt-2">{`${COPYRIGHT_LINE(year)} · ${DATA_SOURCE_LINE}`}</p>
        </div>
      </div>
    </footer>
  );
}
