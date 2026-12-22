import { cn } from '@/lib/utils';

export function SectionCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-season-border bg-season-surface p-5 shadow-sm',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function StepHeader({
  step,
  title,
  description,
  aside,
}: {
  step: string;
  title: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-holiday-legal">
          {step}
        </p>
        <h2 className="mt-0.5 text-base font-bold text-gray-900">{title}</h2>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-gray-600">{description}</p>
        )}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
  );
}
