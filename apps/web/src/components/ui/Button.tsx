import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-holiday-legal text-white hover:brightness-90',
  secondary: 'bg-gray-100 text-gray-900 hover:bg-gray-200',
  ghost: 'bg-transparent text-gray-900 hover:bg-gray-100',
};

export function Button({ children, variant = 'primary', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn('rounded px-4 py-2 text-sm transition', VARIANTS[variant], className)}
      {...props}
    >
      {children}
    </button>
  );
}
