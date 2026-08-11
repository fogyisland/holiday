/**
 * 可访问性相关的共享类名。
 *
 * `FOCUS_RING`：键盘可见焦点环。用 `focus-visible` 而不是 `focus`，
 * 这样鼠标点击不会留下焦点框，键盘 Tab 才显形——避免为了"好看"
 * 而 `outline: none` 掉整个焦点指示（WCAG 2.4.7 焦点可见）。
 *
 * 颜色用 `holiday.legal`（品牌红）而非节气强调色：焦点环必须在任何节气
 * 配色下都稳定可辨，不能跟着背景一起漂移。`ring-offset-2` 的偏移底色
 * 走 `--tw-ring-offset-color`，默认白，与浅色表面一致。
 *
 * 用法：拼进交互元素（button / a / input / select）的 className。
 */
export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-holiday-legal focus-visible:ring-offset-2';
