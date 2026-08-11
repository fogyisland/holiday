import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

type Variant = 'primary' | 'secondary' | 'ghost';

/**
 * 三个变体都刻意**不**接节气色：按钮是可点控件，可供性需要稳定的颜色，
 * 节气主题只负责页面与卡片的表面层。`primary` 用品牌红 `holiday.legal`，
 * 其余走中性灰。
 */
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-holiday-legal text-white hover:brightness-90',
  secondary: 'bg-gray-100 text-gray-900 hover:bg-gray-200',
  ghost: 'bg-transparent text-gray-900 hover:bg-gray-100',
};

export function Button({ children, variant = 'primary', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        'rounded px-4 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-60',
        FOCUS_RING,
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
