/**
 * Web layer 的星座清单。
 *
 * 这里有一处细节：`packages/data-ingest/src/sources/horoscopeGenerator.ts` 导出一个
 * 规范化的 ZODIAC_SIGNS tuple（以摩羯为首），但 data-ingest 不在 web 的依赖图里，
 * 不能直接 import。如果以后想把 slug 顺序和数据来源完全锁住，唯一干净的做法是
 * 把这个清单挪到 `packages/shared`，目前暂用 web 局部常量；顺序与 data-ingest
 * 那边对齐（capricorn 在最前）。
 *
 * Pickers 与 `generateStaticParams` 都从这套常量派生，避免两份硬编码漂移。
 */
export const ZODIAC_SIGNS: ReadonlyArray<{ sign: string; nameZh: string }> = [
  { sign: 'capricorn', nameZh: '摩羯' },
  { sign: 'aquarius', nameZh: '水瓶' },
  { sign: 'pisces', nameZh: '双鱼' },
  { sign: 'aries', nameZh: '白羊' },
  { sign: 'taurus', nameZh: '金牛' },
  { sign: 'gemini', nameZh: '双子' },
  { sign: 'cancer', nameZh: '巨蟹' },
  { sign: 'leo', nameZh: '狮子' },
  { sign: 'virgo', nameZh: '处女' },
  { sign: 'libra', nameZh: '天秤' },
  { sign: 'scorpio', nameZh: '天蝎' },
  { sign: 'sagittarius', nameZh: '射手' },
];

const VALID_SIGNS: ReadonlySet<string> = new Set(ZODIAC_SIGNS.map((z) => z.sign));

export function isValidZodiacSign(slug: string): boolean {
  return VALID_SIGNS.has(slug);
}
