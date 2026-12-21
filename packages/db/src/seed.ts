import type Database from 'better-sqlite3';
import { PENSION_REGION_SEEDS } from '@holiday/shared';

export const ZODIAC_SIGNS = [
  { sign: 'capricorn', name_zh: '摩羯座', name_en: 'Capricorn', date_from: '12-22', date_to: '01-19', element: 'earth' },
  { sign: 'aquarius', name_zh: '水瓶座', name_en: 'Aquarius', date_from: '01-20', date_to: '02-18', element: 'air' },
  { sign: 'pisces', name_zh: '双鱼座', name_en: 'Pisces', date_from: '02-19', date_to: '03-20', element: 'water' },
  { sign: 'aries', name_zh: '白羊座', name_en: 'Aries', date_from: '03-21', date_to: '04-19', element: 'fire' },
  { sign: 'taurus', name_zh: '金牛座', name_en: 'Taurus', date_from: '04-20', date_to: '05-20', element: 'earth' },
  { sign: 'gemini', name_zh: '双子座', name_en: 'Gemini', date_from: '05-21', date_to: '06-21', element: 'air' },
  { sign: 'cancer', name_zh: '巨蟹座', name_en: 'Cancer', date_from: '06-22', date_to: '07-22', element: 'water' },
  { sign: 'leo', name_zh: '狮子座', name_en: 'Leo', date_from: '07-23', date_to: '08-22', element: 'fire' },
  { sign: 'virgo', name_zh: '处女座', name_en: 'Virgo', date_from: '08-23', date_to: '09-22', element: 'earth' },
  { sign: 'libra', name_zh: '天秤座', name_en: 'Libra', date_from: '09-23', date_to: '10-23', element: 'air' },
  { sign: 'scorpio', name_zh: '天蝎座', name_en: 'Scorpio', date_from: '10-24', date_to: '11-22', element: 'water' },
  { sign: 'sagittarius', name_zh: '射手座', name_en: 'Sagittarius', date_from: '11-23', date_to: '12-21', element: 'fire' },
];

export function seedZodiacSigns(db: Database.Database): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO zodiac_signs (sign, name_zh, name_en, date_from, date_to, element)
    VALUES (@sign, @name_zh, @name_en, @date_from, @date_to, @element)
  `);
  for (const s of ZODIAC_SIGNS) stmt.run(s);
}

/**
 * 传统节日元数据。
 *
 * 内容是**通行说法**的常识性描述（起源、习俗、禁忌、饮食、吉祥话），
 * 不做史料考据，也不声称唯一正确——各家说法有出入时以「一说」并列。
 *
 * 用 `INSERT OR IGNORE`：这是静态参考数据，已有的行不覆盖，
 * 避免每次启动都把手工修订过的内容刷掉。
 */
export const HOLIDAYS_META: Array<{
  id: string;
  name_zh: string;
  name_en: string | null;
  description: string | null;
  origin: string | null;
  customs: string[];
  taboos: string[];
  food: string | null;
  greeting: string | null;
}> = [
  {
    id: 'spring-festival',
    name_zh: '春节',
    name_en: 'Spring Festival',
    description: '农历正月初一，农历新年的第一天。',
    origin: '源于上古的岁首祈岁与祭祀习俗，后逐渐演变为驱邪祈福、团圆聚合的传统年节。',
    customs: ['贴春联', '吃年夜饭', '守岁', '拜年', '放爆竹', '走亲戚'],
    taboos: ['扫尘日忌打碎器物', '服药日忌服药'],
    food: '年夜饭、饺子、年糕、汤圆、腊八粥',
    greeting: '新年好，恭喜发财，万事如意',
  },
  {
    id: 'chuxi',
    name_zh: '除夕',
    name_en: "Chinese New Year's Eve",
    description: '农历腊月最后一天，春节的前一天。',
    origin: '旧时称岁首次日为「除日」，有除旧布新之意。',
    customs: ['贴春联', '祭祖', '守岁', '吃年夜饭'],
    taboos: ['不倒垃圾', '不洗头'],
    food: '年夜饭、汤圆、馄饨',
    greeting: '岁岁平安',
  },
  {
    id: 'lantern-festival',
    name_zh: '元宵节',
    name_en: 'Lantern Festival',
    description: '农历正月十五，又称上元节、灯节。',
    origin: '源于元宵张灯观灯之俗，相传汉文帝为纪念平乱诸吕而设。',
    customs: ['张灯结彩', '猜灯谜', '观灯会', '吃元宵'],
    taboos: ['不理灯烛', '不为别人灭灯'],
    food: '元宵、汤圆',
    greeting: '元宵节快乐',
  },
  {
    id: 'qingming',
    name_zh: '清明节',
    name_en: 'Qingming Festival',
    description: '公历 4 月 4 日或 5 日，兼具自然与人文双重含义的传统节日。',
    origin: '由节气「清明」演化而来，是祭祖、扫墓踏青的日子。',
    customs: ['扫墓祭祖', '踏青郊游', '插柳', '放风筝'],
    taboos: ['在墓地嬉闹', '穿红衣祭祀'],
    food: '青团、艾粄、馓子',
    greeting: '清明安康',
  },
  {
    id: 'dragon-boat',
    name_zh: '端午节',
    name_en: 'Dragon Boat Festival',
    description: '农历五月初五。',
    origin: '一说是纪念屈原，一说是源于夏季驱疫避邪的时令习俗，各地说法不一。',
    customs: ['赛龙舟', '吃粽子', '挂艾草菖蒲', '佩香囊', '饮雄黄酒'],
    taboos: ['忌讳五毒'],
    food: '粽子、咸蛋、咸鱼、雄黄酒',
    greeting: '端午安康',
  },
  {
    id: 'qixi',
    name_zh: '七夕节',
    name_en: 'Qixi Festival',
    description: '农历七月初七，又称乞巧节。',
    origin: '源于牛郎织女传说与古代乞巧风俗。',
    customs: ['穿针乞巧', '晒书', '拜织女'],
    taboos: [],
    food: '巧果、瓜果',
    greeting: '乞巧乞得巧',
  },
  {
    id: 'zhongyuan',
    name_zh: '中元节',
    name_en: 'Ghost Festival',
    description: '农历七月十五。',
    origin: '源于道教与民间的中元普度习俗。',
    customs: ['祭祖', '放河灯', '祭祀亡灵'],
    taboos: ['忌讳打扰亡者'],
    food: '河灯、祭品',
    greeting: '',
  },
  {
    id: 'mid-autumn',
    name_zh: '中秋节',
    name_en: 'Mid-Autumn Festival',
    description: '农历八月十五。',
    origin: '源于上古的秋分祭月，后演变为赏月、团圆的家庭节日。',
    customs: ['赏月', '吃月饼', '燃灯', '供月饼'],
    taboos: [],
    food: '月饼、螃蟹、田螺、桂花酒',
    greeting: '人月两团圆，中秋快乐',
  },
  {
    id: 'chongyang',
    name_zh: '重阳节',
    name_en: 'Double Ninth Festival',
    description: '农历九月初九，又称老人节。',
    origin: '源于古代对九重阳数的避邪传说，后演变为登高、敬老。',
    customs: ['登高', '赏菊', '插茱萸', '敬老'],
    taboos: [],
    food: '重阳糕、菊花酒',
    greeting: '敬老长寿',
  },
  {
    id: 'laba',
    name_zh: '腊八节',
    name_en: "Laba Festival",
    description: '农历腊月初八。',
    origin: '源于佛教「释迦牟尼成道日」的传说，后成为民间熬腊八粥的时节。',
    customs: ['熬腊八粥', '泡腊八蒜'],
    taboos: [],
    food: '腊八粥',
    greeting: '腊八粥暖，岁岁吉祥',
  },
  {
    id: 'dongzhi',
    name_zh: '冬至',
    name_en: 'Winter Solstice',
    description: '二十四节气之一。',
    origin: '古人视冬至为阴阳交替的节点，有冬至大如年的说法。',
    customs: ['祭祖', '吃饺子（北方）/汤圆（南方）'],
    taboos: [],
    food: '饺子、汤圆、羊肉汤、赤豆粥',
    greeting: '冬至快乐',
  },
  {
    id: 'new-year',
    name_zh: '元旦',
    name_en: "New Year's Day",
    description: '公历 1 月 1 日，法定节假日。',
    origin: '1912 年起施行，民国时期曾定为春节之外的第二个新年。',
    customs: ['放假', '新年计划'],
    taboos: [],
    food: '',
    greeting: '新的一年，新的开始',
  },
  {
    id: 'labour-day',
    name_zh: '劳动节',
    name_en: 'Labour Day',
    description: '公历 5 月 1 日，法定节假日。',
    origin: '源于工人运动，1886 年芝加哥大罢工；中国自 2008 年起将其定为法定节假日。',
    customs: ['放假', '表彰劳动者'],
    taboos: [],
    food: '',
    greeting: '劳动最光荣',
  },
  {
    id: 'national-day',
    name_zh: '国庆节',
    name_en: 'National Day',
    description: '公历 10 月 1 日，法定节假日。',
    origin: '1949 年 10 月 1 日中华人民共和国成立。',
    customs: ['升旗', '庆祝', '出游'],
    taboos: [],
    food: '',
    greeting: '国庆快乐',
  },
];

/**
 * 写入节日元数据。
 *
 * `INSERT OR IGNORE`——只补齐缺失的行，不覆盖已有内容。
 */
export function seedHolidaysMeta(db: Database.Database): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO holidays_meta
      (id, name_zh, name_en, description, origin, customs, taboos, food, greeting)
    VALUES
      (@id, @name_zh, @name_en, @description, @origin, @customs, @taboos, @food, @greeting)
  `);
  for (const m of HOLIDAYS_META) {
    stmt.run({
      ...m,
      customs: JSON.stringify(m.customs),
      taboos: JSON.stringify(m.taboos),
    });
  }
}

/**
 * 写入全国 31 个省/市基本养老金计发基数参考数据（INSERT OR IGNORE 不覆盖后台修订值）。
 */
export function seedPensionBases(db: Database.Database): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO pension_bases
      (region_code, region_name, year, wage_base, transition_coeff, source, source_url, note)
    VALUES
      (@regionCode, @regionName, @year, @wageBase, @transitionCoeff, @source, @sourceUrl, @note)
  `);
  for (const row of PENSION_REGION_SEEDS) {
    stmt.run(row);
  }
}