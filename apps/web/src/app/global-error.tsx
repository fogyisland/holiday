'use client';

import { useEffect } from 'react';

/**
 * 根级错误边界。
 *
 * 与 `app/error.tsx` 的区别：后者只能接住**页面**抛出的错误；
 * 根布局自己（`<html>` / `<body>` / 主题变量注入）出错时，React 会一路冒到
 * 根，此时只有 `global-error.tsx` 能接住。
 *
 * 它必须自己渲染 `<html>` 与 `<body>`——因为根布局已经挂了，
 * 不能指望它把外壳渲染出来。
 *
 * 这里刻意不引用站点的主题 CSS 变量（`--season-*`）：那些变量由根布局注入，
 * 根布局已经出问题时它们可能不存在。用中性灰白写死，保证这一页永远能显示出来。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global-error]', error.digest ?? 'no-digest', error.message);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: "'PingFang SC', 'Microsoft YaHei', sans-serif",
          background: '#f9fafb',
          color: '#111827',
        }}
      >
        <div style={{ maxWidth: '32rem', padding: '2rem', textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>站点遇到了严重错误</h1>
          <p style={{ fontSize: '0.875rem', color: '#4b5563', marginTop: '0.75rem' }}>
            页面外壳本身没能正常渲染。请重试；如果反复出现，请把下面的错误码一并反馈。
          </p>
          {error.digest && (
            <p style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.75rem' }}>
              错误码：<code>{error.digest}</code>
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: '1.5rem',
              padding: '0.5rem 1rem',
              borderRadius: '0.375rem',
              border: 'none',
              background: '#c62828',
              color: '#fff',
              fontSize: '0.875rem',
              cursor: 'pointer',
            }}
          >
            重试
          </button>
        </div>
      </body>
    </html>
  );
}
