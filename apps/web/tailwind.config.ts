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
      },
    },
  },
  plugins: [],
} satisfies Config;