import type { Almanac } from './types.js';
import { chineseDayName, chineseMonthName } from './lunar.js';
import { Solar } from 'lunar-javascript';

/**
 * 按公历日期生成一条黄历行（与 `almanac` 表同构）。
 *
 * 全部字段直接取自 `lunar-javascript` 的推算结果：宜忌、冲煞、星宿、吉神凶煞、
 * 神位方位与彭祖百忌。采集器写库与 API 未采集年份的按需兜底共用这一个实现，
 * 保证两边对同一天给出同一份黄历。
 */
export function generateAlmanacRow(date: string): Almanac {
  const [y, m, d] = date.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) {
    throw new Error(`Invalid date: ${date}`);
  }
  const solar = Solar.fromYmd(y, m, d);
  const lunar = solar.getLunar();
  const rawMonth = lunar.getMonth();

  return {
    date,
    lunarYear: lunar.getYearInGanZhi(),
    lunarMonth: rawMonth,
    lunarDay: lunar.getDay(),
    monthZh: chineseMonthName(rawMonth, rawMonth < 0),
    dayZh: chineseDayName(lunar.getDay()),
    ganzhiYear: lunar.getYearInGanZhi(),
    ganzhiMonth: lunar.getMonthInGanZhi(),
    ganzhiDay: lunar.getDayInGanZhi(),
    yi: lunar.getDayYi(),
    ji: lunar.getDayJi(),
    chong: `冲${lunar.getDayChongShengXiao()}煞${lunar.getDaySha()}`,
    xingxiu: lunar.getXiu(),
    jishen: lunar.getDayJiShen(),
    xiongshen: lunar.getDayXiongSha(),
    caiShen: lunar.getDayPositionCaiDesc(),
    xiShen: lunar.getDayPositionXiDesc(),
    fuShen: lunar.getDayPositionFuDesc(),
    pengzu: {
      gan: lunar.getPengZuGan(),
      zhi: lunar.getPengZuZhi(),
    },
    source: 'computed',
  };
}
