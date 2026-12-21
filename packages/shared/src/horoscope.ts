import type { Horoscope } from './types.js';
import { ZODIAC_SIGN_SLUGS } from './types.js';

/**
 * 每日星座运势的确定性生成器。
 *
 * 放在 shared 是为了让采集器（写入 horoscope 表）与 API 兜底（未采集日期按需计算）
 * 使用同一套算法——两边各写一份迟早会算出不同的结果。
 * 结果由 `date + sign` 的哈希播种，同一天同一星座永远相同。
 */

/** 十二星座标识列表（与旧的 data-ingest 导出保持同形：string[]）。 */
export const ZODIAC_SIGNS = ZODIAC_SIGN_SLUGS;

const COLORS = ['红色', '橙色', '黄色', '绿色', '青色', '蓝色', '紫色', '粉色', '金色', '银色', '白色', '黑色'];

const TEXT_TEMPLATES = {
  overall: [
    '今日运势上升，{period}做事顺心，但避免与人争执。',
    '今日能量充沛，{period}适合推进计划，注意劳逸结合。',
    '今日节奏放缓，{period}宜静思、整理思路。',
    '今日贵人运佳，{period}有望获得支持。',
    '今日情绪波动，{period}小心冲动决策。',
  ],
  love: [
    '桃花较弱，单身者宜保持主动；已有伴侣少计较细节。',
    '感情升温，适合表达真诚感受。',
    '感情平稳，相处中注重倾听。',
    '易有误会，沟通需坦诚。',
    '旧缘可能重提，理性判断。',
  ],
  career: [
    '工作得心应手，可推进重要项目。',
    '团队协作顺畅，注意分清主次。',
    '进展略慢，耐心是取胜关键。',
    '小心阻碍，避开锋芒。',
    '贵人相助，可大胆尝试新方案。',
  ],
  wealth: [
    '财运一般，避免大额支出。',
    '正财运佳，可适度投资。',
    '偏财有戏，但需控制风险。',
    '守财为上，慎对借贷。',
    '有意外收获，理性消费。',
  ],
  health: [
    '注意休息，避免熬夜。',
    '适合运动，增强体质。',
    '饮食清淡，忌辛辣。',
    '精神状态良好。',
    '小心呼吸道不适。',
  ],
};

const PERIODS = ['上午', '中午', '下午', '傍晚', '晚上'];

function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 0x100000000;
    return s / 0x100000000;
  };
}

function pick<T>(arr: readonly T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)]!;
}

function fillTemplate(tpl: string, rand: () => number): string {
  return tpl.replace(/\{period\}/g, pick(PERIODS, rand));
}

export function generateHoroscope(date: string, sign: string): Horoscope {
  const seed = hashSeed(`${date}:${sign}`);
  const rand = rng(seed);

  const overall = 1 + Math.floor(rand() * 5);
  return {
    date,
    sign,
    overall,
    love: 1 + Math.floor(rand() * 5),
    career: 1 + Math.floor(rand() * 5),
    wealth: 1 + Math.floor(rand() * 5),
    health: 1 + Math.floor(rand() * 5),
    overallText: fillTemplate(pick(TEXT_TEMPLATES.overall, rand), rand),
    loveText: pick(TEXT_TEMPLATES.love, rand),
    careerText: pick(TEXT_TEMPLATES.career, rand),
    wealthText: pick(TEXT_TEMPLATES.wealth, rand),
    healthText: pick(TEXT_TEMPLATES.health, rand),
    luckyColor: pick(COLORS, rand),
    luckyNumber: 1 + Math.floor(rand() * 9),
    source: 'computed',
  };
}
