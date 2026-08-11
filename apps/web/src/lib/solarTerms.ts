/**
 * 24 节气视觉主题系统。
 *
 * 设计规则（用户确认）：
 *
 * 1. **4 季基底 + 24 节气微调**：每季 6 个节气，全年 24 个视觉轮换。
 *    季节决定色相家族（春=绿 / 夏=青蓝 / 秋=金褐 / 冬=暖梅），
 *    节气在家族内做 10° 左右的色相位移，形成一年一圈的连续色轮。
 *
 * 2. **冷暖月份翻转**（与实际天气反转，用配色平衡体感）：
 *    - 10 月–3 月 → 偏暖（用暖色抵消冬季的冷感）
 *    - 4 月–9 月 → 偏冷（用冷色抵消夏季的热感）
 *    `tone` 按**节气起始日所在月份**判定，因此恰好 12 暖 / 12 冷。
 *
 *    **节气基底优先**：冷暖只在该节气所属季节的色相家族内做偏移，不会
 *    把季节色掀翻。例：立春在 2 月（暖月），基底仍是春绿，只是偏向
 *    黄绿（暖）而非青绿（冷）；反过来清明在 4 月（冷月），同样是春绿，
 *    但偏向青绿。
 *
 * 3. **颜色应用范围 = 背景 / 卡片 / 边框 / 强调色全调**。
 *    中性灰（divider / text-secondary）与 `holiday.*` 语义色不随节气变化。
 *
 * 无障碍：下表所有配色均已离线校验，`text` 与 `accent` 对 `surface` / `bg` /
 * 渐变末端的对比度全部 ≥ 5.0:1（WCAG AA 正文 4.5:1 有余量）。改色时请重新校验。
 *
 * 节气日期：公历每年浮动 1–2 天，本表取常见起始日写死（`MM-DD`）。
 * 站点只用于视觉主题，不做历法计算，±1 天的误差可以接受。
 */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** 主题色板。`accent` 与 `bgGradient` 见 `SolarTerm`，此处是页面/卡片层的表面色。 */
export interface SolarTermPalette {
  /** 页面背景 */
  bg: string;
  /** 卡片背景 */
  surface: string;
  /** 细边框 */
  border: string;
  /** surface 上的正文主色 */
  text: string;
}

export interface SolarTerm {
  /** 拼音 slug，用作 `data-term` 属性值 */
  slug: string;
  /** 中文名 */
  name: string;
  season: Season;
  /** 冷暖倾向，由起始月份决定（10–3 暖 / 4–9 冷） */
  tone: 'warm' | 'cool';
  /** 强调色（hex） */
  accent: string;
  /** 页面顶部渐变（hex） */
  bgGradient: { from: string; to: string };
  /** 表面色板（hex） */
  palette: SolarTermPalette;
  /** 起始日 `MM-DD`（含） */
  start: string;
  description?: string;
}

/**
 * 24 节气，按公历年内顺序排列（立春起）。
 * 注意 `dongzhi` 冬至跨年：12-22 起，一直到次年 1-5，由 `getSolarTerm` 的
 * 环绕回退处理（见该函数注释）。
 */
export const SOLAR_TERMS: readonly SolarTerm[] = [
  {
    slug: 'lichun', name: '立春', season: 'spring', tone: 'warm', start: '02-04',
    accent: '#457224', bgGradient: { from: '#f8fbf6', to: '#ebf4e4' },
    palette: { bg: '#f6f9f3', surface: '#fdfdfc', border: '#dae4d2', text: '#20271b' },
    description: '东风解冻，万物起始',
  },
  {
    slug: 'yushui', name: '雨水', season: 'spring', tone: 'warm', start: '02-19',
    accent: '#387224', bgGradient: { from: '#f7fbf6', to: '#e8f4e4' },
    palette: { bg: '#f5f9f3', surface: '#fdfdfc', border: '#d7e4d2', text: '#1e271b' },
    description: '獭祭鱼，鸿雁来',
  },
  {
    slug: 'jingzhe', name: '惊蛰', season: 'spring', tone: 'warm', start: '03-05',
    accent: '#2b7425', bgGradient: { from: '#f7fbf6', to: '#e5f4e4' },
    palette: { bg: '#f4f9f3', surface: '#fdfdfc', border: '#d4e4d2', text: '#1c271b' },
    description: '春雷始鸣，蛰虫惊走',
  },
  {
    slug: 'chunfen', name: '春分', season: 'spring', tone: 'warm', start: '03-21',
    accent: '#25742b', bgGradient: { from: '#f6fbf7', to: '#e4f4e5' },
    palette: { bg: '#f3f9f4', surface: '#fcfdfd', border: '#d2e4d4', text: '#1b271c' },
    description: '昼夜均，寒暑平',
  },
  {
    slug: 'qingming', name: '清明', season: 'spring', tone: 'cool', start: '04-05',
    accent: '#2a7254', bgGradient: { from: '#f5faf8', to: '#e2f3ec' },
    palette: { bg: '#f1f8f5', surface: '#fcfdfd', border: '#d2e4dd', text: '#1b2722' },
    description: '气清景明，万物皆显',
  },
  {
    slug: 'guyu', name: '谷雨', season: 'spring', tone: 'cool', start: '04-20',
    accent: '#29705e', bgGradient: { from: '#f5faf9', to: '#e2f3ef' },
    palette: { bg: '#f1f8f7', surface: '#fcfdfd', border: '#d2e4e0', text: '#1b2724' },
    description: '雨生百谷，播种时节',
  },
  {
    slug: 'lixia', name: '立夏', season: 'summer', tone: 'cool', start: '05-06',
    accent: '#2c706a', bgGradient: { from: '#f5fafa', to: '#e2f3f1' },
    palette: { bg: '#f1f8f8', surface: '#fcfdfd', border: '#d3e4e2', text: '#1b2726' },
    description: '蝼蝈鸣，蚯蚓出',
  },
  {
    slug: 'xiaoman', name: '小满', season: 'summer', tone: 'cool', start: '05-21',
    accent: '#2d6e74', bgGradient: { from: '#f5fafa', to: '#e2f1f3' },
    palette: { bg: '#f1f8f8', surface: '#fcfdfd', border: '#d3e2e4', text: '#1b2627' },
    description: '麦粒渐盈，未熟为满',
  },
  {
    slug: 'mangzhong', name: '芒种', season: 'summer', tone: 'cool', start: '06-06',
    accent: '#2f6779', bgGradient: { from: '#f5f9fa', to: '#e2eff3' },
    palette: { bg: '#f1f6f8', surface: '#fcfdfd', border: '#d3e0e4', text: '#1b2427' },
    description: '有芒之谷可稼种',
  },
  {
    slug: 'xiazhi', name: '夏至', season: 'summer', tone: 'cool', start: '06-21',
    accent: '#2f5a79', bgGradient: { from: '#f5f8fa', to: '#e2ecf3' },
    palette: { bg: '#f1f5f8', surface: '#fcfdfd', border: '#d3dde4', text: '#1b2227' },
    description: '日北至，昼最长',
  },
  {
    slug: 'xiaoshu', name: '小暑', season: 'summer', tone: 'cool', start: '07-07',
    accent: '#2f4e79', bgGradient: { from: '#f5f7fa', to: '#e2e9f3' },
    palette: { bg: '#f1f4f8', surface: '#fcfdfd', border: '#d3dae4', text: '#1b2027' },
    description: '温风至，蟋蟀居壁',
  },
  {
    slug: 'dashu', name: '大暑', season: 'summer', tone: 'cool', start: '07-23',
    accent: '#2f4279', bgGradient: { from: '#f5f6fa', to: '#e2e7f3' },
    palette: { bg: '#f1f3f8', surface: '#fcfdfd', border: '#d3d7e4', text: '#1b1e27' },
    description: '腐草为萤，土润溽暑',
  },
  {
    slug: 'liqiu', name: '立秋', season: 'autumn', tone: 'cool', start: '08-07',
    accent: '#556d38', bgGradient: { from: '#f7f9f5', to: '#ebf1e5' },
    palette: { bg: '#f5f7f2', surface: '#fdfdfd', border: '#dce2d5', text: '#22271b' },
    description: '凉风至，白露生',
  },
  {
    slug: 'chushu', name: '处暑', season: 'autumn', tone: 'cool', start: '08-23',
    accent: '#5c6c37', bgGradient: { from: '#f8f9f5', to: '#edf1e5' },
    palette: { bg: '#f6f7f2', surface: '#fdfdfd', border: '#dee2d5', text: '#24271b' },
    description: '暑气至此而止',
  },
  {
    slug: 'bailu', name: '白露', season: 'autumn', tone: 'cool', start: '09-08',
    accent: '#636a37', bgGradient: { from: '#f9f9f5', to: '#eff1e5' },
    palette: { bg: '#f7f7f2', surface: '#fdfdfd', border: '#e0e2d5', text: '#26271b' },
    description: '露凝而白，鸿雁来',
  },
  {
    slug: 'qiufen', name: '秋分', season: 'autumn', tone: 'cool', start: '09-23',
    accent: '#6a6837', bgGradient: { from: '#f9f9f5', to: '#f1f0e5' },
    palette: { bg: '#f7f7f2', surface: '#fdfdfd', border: '#e2e1d5', text: '#27271b' },
    description: '昼夜均，雷始收声',
  },
  {
    slug: 'hanlu', name: '寒露', season: 'autumn', tone: 'warm', start: '10-08',
    accent: '#745d34', bgGradient: { from: '#faf9f7', to: '#f1ede6' },
    palette: { bg: '#f8f7f4', surface: '#fdfdfd', border: '#e2ddd5', text: '#27231b' },
    description: '露气寒冷，将凝为霜',
  },
  {
    slug: 'shuangjiang', name: '霜降', season: 'autumn', tone: 'warm', start: '10-23',
    accent: '#744f34', bgGradient: { from: '#faf8f7', to: '#f1ebe6' },
    palette: { bg: '#f8f6f4', surface: '#fdfdfd', border: '#e2dad5', text: '#27201b' },
    description: '草木黄落，蛰虫咸俯',
  },
  {
    slug: 'lidong', name: '立冬', season: 'winter', tone: 'warm', start: '11-07',
    accent: '#79422f', bgGradient: { from: '#fbf8f7', to: '#f2e9e5' },
    palette: { bg: '#f9f5f4', surface: '#fdfdfd', border: '#e3d8d4', text: '#271e1b' },
    description: '水始冰，地始冻',
  },
  {
    slug: 'xiaoxue', name: '小雪', season: 'winter', tone: 'warm', start: '11-22',
    accent: '#79352f', bgGradient: { from: '#fbf7f7', to: '#f2e6e5' },
    palette: { bg: '#f9f4f4', surface: '#fdfdfd', border: '#e3d5d4', text: '#271c1b' },
    description: '虹藏不见，闭塞成冬',
  },
  {
    slug: 'daxue', name: '大雪', season: 'winter', tone: 'warm', start: '12-07',
    accent: '#792f35', bgGradient: { from: '#fbf7f7', to: '#f2e5e6' },
    palette: { bg: '#f9f4f4', surface: '#fdfdfd', border: '#e3d4d5', text: '#271b1c' },
    description: '鹖鴠不鸣，荔挺出',
  },
  {
    slug: 'dongzhi', name: '冬至', season: 'winter', tone: 'warm', start: '12-22',
    accent: '#792f42', bgGradient: { from: '#fbf7f8', to: '#f2e5e9' },
    palette: { bg: '#f9f4f5', surface: '#fdfdfd', border: '#e3d4d8', text: '#271b1e' },
    description: '日南至，昼最短',
  },
  {
    slug: 'xiaohan', name: '小寒', season: 'winter', tone: 'warm', start: '01-06',
    accent: '#792f4e', bgGradient: { from: '#fbf7f8', to: '#f2e5eb' },
    palette: { bg: '#f9f4f6', surface: '#fdfdfd', border: '#e3d4da', text: '#271b20' },
    description: '雁北乡，鹊始巢',
  },
  {
    slug: 'dahan', name: '大寒', season: 'winter', tone: 'warm', start: '01-20',
    accent: '#792f5a', bgGradient: { from: '#fbf7f9', to: '#f2e5ed' },
    palette: { bg: '#f9f4f7', surface: '#fdfdfd', border: '#e3d4dd', text: '#271b22' },
    description: '寒气之逆极，一岁将周',
  },
] as const;

/** 兜底节气：日期非法或早于全年第一个起始日（1-1 ~ 1-5）时使用。见 `getSolarTerm`。 */
const DONGZHI = SOLAR_TERMS.find((t) => t.slug === 'dongzhi') as SolarTerm;

/**
 * 按 `start` 升序（`MM-DD` 字符串序即时间序）排好的副本。
 * `SOLAR_TERMS` 是"立春起"的文化顺序，小寒/大寒排在末尾但公历上在年初，
 * 查表必须按公历序，所以这里另存一份。
 */
const BY_START: readonly SolarTerm[] = [...SOLAR_TERMS].sort((a, b) =>
  a.start.localeCompare(b.start),
);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 把 `YYYY-MM-DD` 映射到所属节气。
 *
 * 算法：取 `MM-DD`，在按公历排序的表里找**最后一个 start ≤ MM-DD** 的节气。
 *
 * 冬至跨年（方案 A：环绕回退）：全年第一个 start 是小寒 `01-06`，
 * 于是 `01-01 ~ 01-05` 找不到任何 start ≤ 它，此时回退到冬至——
 * 因为冬至 `12-22` 是上一年的最后一个节气，正好覆盖到次年 1-5。
 * 这样不需要为冬至写两段区间，也不需要跨年判断分支。
 *
 * 非法日期（格式不符）同样回退到冬至，保证调用方永远拿到一个可用主题，
 * 不会因为一个脏日期把整个页面的配色打空。
 */
export function getSolarTerm(dateIso: string): SolarTerm {
  if (!ISO_DATE.test(dateIso)) return DONGZHI;
  const monthDay = dateIso.slice(5);
  let found: SolarTerm | null = null;
  for (const term of BY_START) {
    if (term.start <= monthDay) found = term;
    else break;
  }
  return found ?? DONGZHI;
}

/** `#rrggbb` → `"r g b"`，供 Tailwind 的 `rgb(var(--x) / <alpha-value>)` 使用。 */
export function hexToRgbChannels(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r} ${g} ${b}`;
}

/**
 * 生成该节气的 CSS 自定义属性块，注入到 `<html>` 上。
 *
 * 只输出**当前**节气的一份变量（约 300 字节），而不是把 24 套全塞进
 * globals.css——后者既浪费传输，也会和本文件的数组产生漂移。
 */
export function solarTermCssVars(term: SolarTerm): string {
  const { palette, accent, bgGradient } = term;
  return [
    `--season-bg:${hexToRgbChannels(palette.bg)}`,
    `--season-surface:${hexToRgbChannels(palette.surface)}`,
    `--season-border:${hexToRgbChannels(palette.border)}`,
    `--season-accent:${hexToRgbChannels(accent)}`,
    `--season-text:${hexToRgbChannels(palette.text)}`,
    `--season-gradient-from:${bgGradient.from}`,
    `--season-gradient-to:${bgGradient.to}`,
  ].join(';');
}
