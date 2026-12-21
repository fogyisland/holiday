import { cn } from '@/lib/utils';

/**
 * 商务页的区块标题。
 *
 * 统一「眉标 + 标题 + 描述」的三段式，让首页的各个区块读起来是同一套版式，
 * 而不是每个区块自己发明一套标题格式。
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mb-6 max-w-2xl',
        align === 'center' && 'mx-auto text-center',
        className,
      )}
    >
      {eyebrow && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-holiday-legal">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
      {description && <p className="mt-2 leading-relaxed text-gray-700">{description}</p>}
    </div>
  );
}
