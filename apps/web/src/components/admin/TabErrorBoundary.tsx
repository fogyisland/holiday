'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';

interface Props {
  /** 出错时显示的模块名。 */
  label: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 单个后台标签页的错误边界。
 *
 * ## 为什么需要它
 *
 * Next 的 `app/error.tsx` 是**整页**边界：任何一个客户端组件抛错，
 * 整页就变成错误页 —— 管理员连「切到别的标签页」都做不到。
 *
 * 后台是「一个页面里十一个互相独立的模块」，一个模块的数据格式出问题
 * 不该把其它十个一起带走。所以每个标签页各自包一层：
 * 出错的模块显示「这个模块加载失败」+ 重试按钮，其它模块照常可用。
 */
export class TabErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[admin-tab:${this.props.label}]`, error, info.componentStack);
  }

  private reset = () => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <section className="rounded-lg border border-holiday-legal/40 bg-season-surface p-5">
        <h2 className="mb-2 text-lg font-bold">「{this.props.label}」模块加载失败</h2>
        <p className="mb-3 text-sm text-gray-700">
          这个模块出了点问题，其它模块不受影响。可以先重试；若反复出现，请检查后端日志。
        </p>
        <p className="mb-4 break-words rounded border border-season-border bg-season-bg px-3 py-2 font-mono text-xs text-gray-700">
          {error.message}
        </p>
        <button
          type="button"
          onClick={this.reset}
          className={cn(
            'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
            FOCUS_RING,
          )}
        >
          重试
        </button>
      </section>
    );
  }
}
