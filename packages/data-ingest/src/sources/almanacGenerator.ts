import type { Almanac } from '@holiday/shared';
import { Solar } from 'lunar-javascript';

const YI_POOL = [
  '祭祀', '祈福', '求嗣', '开光', '塑绘', '斋醮', '订盟', '纳采',
  '裁衣', '冠笄', '嫁娶', '纳婿', '沐浴', '理发', '扫舍', '放水',
  '开市', '交易', '立券', '纳财', '开池', '作厕', '结网', '经络',
  '安床', '安门', '修造', '动土', '上梁', '竖柱', '起基', '造屋',
  '栽种', '纳畜', '牧养', '破土', '安葬', '启钻', '入殓', '移柩',
];

const JI_POOL = [
  '嫁娶', '入宅', '移徙', '安葬', '破土', '开市', '交易', '立券',
  '出行', '修造', '动土', '上梁', '竖柱', '开光', '祈福', '求嗣',
  '针灸', '作灶', '掘井', '造桥', '筑堤', '开仓', '出货财', '放水',
];

const XING_XIU = [
  '角宿', '亢宿', '氐宿', '房宿', '心宿', '尾宿', '箕宿',
  '斗宿', '牛宿', '女宿', '虚宿', '危宿', '室宿', '壁宿',
  '奎宿', '娄宿', '胃宿', '昴宿', '毕宿', '觜宿', '参宿',
  '井宿', '鬼宿', '柳宿', '星宿', '张宿', '翼宿', '轸宿',
];

const DIRECTIONS = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
// Single-character directions for chong-sha format ("冲X煞北" not "冲X煞正北")
const CHONG_SHA_DIR = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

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

function pickN<T>(arr: T[], n: number, rand: () => number): T[] {
  const pool = [...arr];
  const out: T[] = [];
  for (let i = 0; i < n && pool.length > 0; i++) {
    const idx = Math.floor(rand() * pool.length);
    const picked = pool.splice(idx, 1)[0];
    if (picked !== undefined) {
      out.push(picked);
    }
  }
  return out;
}

function chineseMonth(n: number): string {
  const chinese = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
  return `${chinese[n - 1] ?? n}月`;
}

function chineseDay(n: number): string {
  const digit = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n === 20) return '二十';
  if (n === 30) return '三十';
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (tens === 0) return `初${digit[ones - 1] ?? ''}`;
  if (tens === 1) return `十${digit[ones - 1] ?? ''}`;
  if (ones === 0) return `${digit[tens - 1] ?? ''}十`;
  return `${digit[tens - 1] ?? ''}十${digit[ones - 1] ?? ''}`;
}

const PENGZU_GAN = '甲不开仓财物耗散 乙不栽植千株不长 丙不修灶必见灾殃 丁不剃头头必生疮 戊不受田田主不祥 己不破券破则损伤 庚不经络织机虚张 辛不合酱主人不尝 壬不汲水更难提防 癸不词讼理弱敌强';
const PENGZU_ZHI = '子不问卜自惹灾殃 丑不冠带主不还乡 寅不祭祀神鬼不尝 卯不穿井水泉不香 辰不哭泣必主重丧 巳不远行财物伏藏 午不苫盖屋主更张 未不服药毒气入肠 申不安床鬼祟入房 酉不宴客醉坐颠狂 戌不吃犬作怪上床 亥不嫁娶不利新郎';

export function generateAlmanac(date: string): Almanac {
  const [y, m, d] = date.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) {
    throw new Error(`Invalid date: ${date}`);
  }
  const solar = Solar.fromYmd(y, m, d);
  const lunar = solar.getLunar();

  const seed = hashSeed(date);
  const rand = rng(seed);

  const yi = pickN(YI_POOL, 4 + Math.floor(rand() * 3), rand);
  const ji = pickN(JI_POOL, 3 + Math.floor(rand() * 3), rand).filter((j) => !yi.includes(j));

  const dayZhi = lunar.getDayZhi();
  // Bug fix: lunar-javascript's getDayShengXiao() takes no args.
  // Use getDayChongDesc() which returns "(X)Y" format like "(壬)寅" — extract
  // the zodiac (last char) for the "冲X" part of "冲X煞Y".
  const chongDesc = lunar.getDayChongDesc();
  const chongAnimal = chongDesc.slice(-1);
  const chongDir = CHONG_SHA_DIR[parseChongSha(dayZhi)] ?? '';
  const chong = `冲${chongAnimal}煞${chongDir}`;

  const xingxiu = XING_XIU[Math.floor(rand() * XING_XIU.length)] ?? '心宿';

  const pengzu = {
    gan: getPengzuGan(lunar.getDayInGanZhi().charAt(0)),
    zhi: getPengzuZhi(dayZhi),
  };

  return {
    date,
    lunarYear: lunar.getYearInGanZhi(),
    lunarMonth: lunar.getMonth(),
    lunarDay: lunar.getDay(),
    monthZh: chineseMonth(lunar.getMonth()),
    dayZh: chineseDay(lunar.getDay()),
    ganzhiYear: lunar.getYearInGanZhi(),
    ganzhiMonth: lunar.getMonthInGanZhi(),
    ganzhiDay: lunar.getDayInGanZhi(),
    yi,
    ji,
    chong,
    xingxiu,
    jishen: ['天德', '月德', '天恩'].filter(() => rand() > 0.5),
    xiongshen: ['五虚', '土符', '九空'].filter(() => rand() > 0.6),
    caiShen: DIRECTIONS[Math.floor(rand() * DIRECTIONS.length)] ?? '正南',
    xiShen: DIRECTIONS[Math.floor(rand() * DIRECTIONS.length)] ?? '东南',
    fuShen: DIRECTIONS[Math.floor(rand() * DIRECTIONS.length)] ?? '东北',
    pengzu,
    source: 'computed',
  };
}

function parseChongSha(zhi: string): number {
  const map: Record<string, number> = {
    子: 0, 丑: 1, 寅: 2, 卯: 3, 辰: 4, 巳: 5,
    午: 6, 未: 7, 申: 0, 酉: 1, 戌: 2, 亥: 3,
  };
  return map[zhi] ?? 0;
}

function getPengzuGan(gan: string): string {
  const map = parsePairs(PENGZU_GAN);
  return map[gan] ?? '';
}

function getPengzuZhi(zhi: string): string {
  const map = parsePairs(PENGZU_ZHI);
  return map[zhi] ?? '';
}

function parsePairs(s: string): Record<string, string> {
  const pairs = s.split(/\s+/);
  const out: Record<string, string> = {};
  for (let i = 0; i < pairs.length - 1; i += 2) {
    const key = pairs[i]?.charAt(0);
    const val = pairs[i + 1];
    if (key && val) out[key] = val;
  }
  return out;
}