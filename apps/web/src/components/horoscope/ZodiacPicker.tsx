import Link from 'next/link';
import { ZODIAC_SIGNS } from '@/lib/zodiac';

/**
 * 十二星座选择网格。清单来自 `@/lib/zodiac`，与 `generateStaticParams` 共享同一来源。
 * 选中态使用 `holiday.legal/10` 浅红底——不硬编码 Tailwind 品牌色字面量。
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
            className={
              isActive
                ? 'rounded border border-holiday-legal bg-holiday-legal/10 p-2 text-center text-sm font-semibold text-holiday-legal'
                : 'rounded border border-gray-200 p-2 text-center text-sm hover:bg-gray-50'
            }
          >
            {z.nameZh}
          </Link>
        );
      })}
    </div>
  );
}
