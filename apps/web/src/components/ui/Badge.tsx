import { cn } from '@/lib/utils';

type Variant = 'legal' | 'rest' | 'work' | 'makeup' | 'default';

const VARIANTS: Record<Variant, string> = {
  legal: 'bg-holiday-legal/10 text-holiday-legal',
  rest: 'bg-holiday-rest/15 text-holiday-rest',
  work: 'bg-holiday-work text-gray-700',
  makeup: 'bg-holiday-makeup/30 text-gray-800',
  default: 'bg-blue-100 text-blue-700',
};

export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: Variant }) {
  return (
    <span className={cn('inline-block rounded px-2 py-0.5 text-xs', VARIANTS[variant])}>{children}</span>
  );
}
