/**
 * `lunar-javascript` 的类型声明。
 *
 * 该库不自带 `.d.ts`，这里只声明本仓库**实际调用**到的方法。
 * 声明面按需增长：新增调用前先在这里补上签名，否则 `tsc` 会报
 * "Property does not exist"。
 *
 * 注意 `Lunar.getMonth()` 的符号约定：闰月返回**负数**
 * （如农历 2020 年闰四月 → -4），非闰月返回正数。
 */
declare module 'lunar-javascript' {
  export class Solar {
    static fromYmd(year: number, month: number, day: number): Solar;
    static fromYmdHms(
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number,
    ): Solar;
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getLunar(): Lunar;
    toYmd(): string;
    next(days: number): Solar;
  }

  export class Lunar {
    static fromYmd(year: number, month: number, day: number): Lunar;
    static fromYmdHms(
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number,
    ): Lunar;
    getYear(): number;
    /** 闰月为负数。 */
    getMonth(): number;
    getDay(): number;
    getSolar(): Solar;
    /** '正' | '二' | … | '冬' | '腊' | '闰四'（不含「月」字）。 */
    getMonthInChinese(): string;
    /** '初一' | '十五' | '廿九' | '三十'。 */
    getDayInChinese(): string;
    getYearInGanZhi(): string;
    getMonthInGanZhi(): string;
    getDayInGanZhi(): string;
    getDayZhi(): string;
    /** '(壬寅)虎' */
    getDayChongDesc(): string;
    /** 冲的生肖，如 '虎'。 */
    getDayChongShengXiao(): string;
    /** 煞的方位，如 '南'。 */
    getDaySha(): string;
    /** 宿，如 '奎'。 */
    getXiu(): string;
    /** 该日节气名；非节气日返回空字符串。 */
    getJieQi(): string;
    getYearShengXiao(): string;
    getDayShengXiao(): string;
    getDayYi(sect?: number): string[];
    getDayJi(sect?: number): string[];
    getDayJiShen(): string[];
    getDayXiongSha(): string[];
    getDayPositionXiDesc(): string;
    getDayPositionFuDesc(): string;
    getDayPositionCaiDesc(): string;
    getPengZuGan(): string;
    getPengZuZhi(): string;
    getDayNaYin(): string;
    getZhiXing(): string;
    getDayTianShen(): string;
    getDayTianShenType(): string;
    getDayTianShenLuck(): string;
    getFestivals(): string[];
    getOtherFestivals(): string[];
    /** 该农历年（以春节所在公历年计）的节气表：公历日期 → 节气。 */
    getJieQiTable(): Record<string, Solar>;
  }
}
