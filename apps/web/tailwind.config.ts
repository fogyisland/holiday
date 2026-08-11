import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['PingFang SC', 'Microsoft YaHei', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        holiday: {
          legal: '#dc2626',
          rest: '#f59e0b',
          work: '#f3f4f6',
          makeup: '#9ca3af',
          yi: '#16a34a',
          ji: '#dc2626',
        },
        /**
         * 24 节气主题色。真实取值由 `<html>` 上的内联 CSS 变量提供
         * （见 `src/app/layout.tsx` + `src/lib/solarTerms.ts`），
         * `globals.css` 的 `:root` 里有一套中性兜底，保证变量缺失时不会塌成透明。
         *
         * 只覆盖 surface 层（背景 / 卡片 / 边框 / 强调 / 正文），
         * 不触碰上面的 `holiday.*` 语义色。
         */
        season: {
          bg: 'rgb(var(--season-bg) / <alpha-value>)',
          surface: 'rgb(var(--season-surface) / <alpha-value>)',
          border: 'rgb(var(--season-border) / <alpha-value>)',
          accent: 'rgb(var(--season-accent) / <alpha-value>)',
          text: 'rgb(var(--season-text) / <alpha-value>)',
        },
      },
      backgroundImage: {
        // 首屏卡片用的节气渐变，端点同样来自 CSS 变量。
        'season-gradient':
          'linear-gradient(135deg, var(--season-gradient-from), var(--season-gradient-to))',
      },
    },
  },
  plugins: [],
} satisfies Config;