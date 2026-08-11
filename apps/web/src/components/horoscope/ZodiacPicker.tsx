import Link from 'next/link';
import { ZODIAC_SIGNS } from '@/lib/zodiac';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

/**
 * 十二星座选择网格。清单来自 `@/lib/zodiac`，与 `generateStaticParams` 共享同一来源。
 * 选中态使用 `holiday.legal/10` 浅红底——不硬编码 Tailwind 品牌色字面量；
 * 未选中态是普通表面，跟随节气主题。
 */
export function ZodiacPicker({ active }: { active?: string }) {
  return (
    <div className="grid grid-cols-4 gap-2 md:grid-cols-6" role="navigation" aria-label="选择星座">
      {ZODIAC_SIGNS.map((z) => {
        const isActive = active === z.sign;
        return (
          <Link
            key={z.sign}
            href={`/horoscope/${z.sign}`}
            aria-current={isActive ? 'page' : undefined}
            data-active={isActive ? 'true' : 'false'}
            data-sign={z.sign}
            className={cn(
              'rounded border p-2 text-center text-sm transition',
              FOCUS_RING,
              isActive
                ? 'border-holiday-legal bg-holiday-legal/10 font-semibold text-holiday-legal'
                : 'border-season-border bg-season-surface hover:border-season-accent',
            )}
          >
            {z.nameZh}
          </Link>
        );
      })}
    </div>
  );
}
