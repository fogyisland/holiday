import { cn } from '@/lib/utils';

type Variant = 'legal' | 'rest' | 'work' | 'makeup' | 'default';

const VARIANTS: Record<Variant, string> = {
  legal: 'bg-red-100 text-red-700',
  rest: 'bg-amber-100 text-amber-700',
  work: 'bg-gray-100 text-gray-700',
  makeup: 'bg-gray-300 text-gray-800',
  default: 'bg-blue-100 text-blue-700',
};

export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: Variant }) {
  return (
    <span className={cn('inline-block rounded px-2 py-0.5 text-xs', VARIANTS[variant])}>{children}</span>
  );
}
