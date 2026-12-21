import { describe, it, expect } from 'vitest';
import { parseNoticeText } from '../src/parsers/holidayNotice.js';

/**
 * 2026 年国务院办公厅公告的**真实正文**（国办发明电〔2025〕7号）。
 *
 * 这段文本来自 gov.cn 政策页原文，是采集器必须能吃下的格式：
 * 节日名在前面、日期后面带星期或农历标注、"至"与日期之间隔着括号。
 *
 * 早期版本的解析器只认「10月1日至7日放假调休」这种简化写法，
 * 对真实公告**一条都匹配不到**——数据因此一直退回规则引擎推算。
 */
const REAL_2026_NOTICE =
  '国务院办公厅关于2026年部分节假日安排的通知国办发明电〔2025〕7号' +
  '各省、自治区、直辖市人民政府，国务院各部委、各直属机构：经国务院批准，现将2026年元旦、春节、清明节、劳动节、端午节、中秋节和国庆节放假调休日期的具体安排通知如下。' +
  '一、元旦：1月1日（周四）至3日（周六）放假调休，共3天。1月4日（周日）上班。' +
  '二、春节：2月15日（农历腊月二十八、周日）至23日（农历正月初七、周一）放假调休，共9天。2月14日（周六）、2月28日（周六）上班。' +
  '三、清明节：4月4日（周六）至6日（周一）放假，共3天。' +
  '四、劳动节：5月1日（周五）至5日（周二）放假调休，共5天。5月9日（周六）上班。' +
  '五、端午节：6月19日（周五）至21日（周日）放假，共3天。' +
  '六、中秋节：9月25日（周五）至27日（周日）放假，共3天。' +
  '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。9月20日（周日）、10月10日（周六）上班。';

describe('integration: 2026 年国务院公告原文', () => {
  it('解析出全部 7 个假期区段', () => {
    const result = parseNoticeText(REAL_2026_NOTICE, 2026);
    expect(result.holidays).toHaveLength(7);
    expect(result.holidays).toEqual([
      { start: '2026-01-01', end: '2026-01-03', name: '元旦' },
      { start: '2026-02-15', end: '2026-02-23', name: '春节' },
      { start: '2026-04-04', end: '2026-04-06', name: '清明节' },
      { start: '2026-05-01', end: '2026-05-05', name: '劳动节' },
      { start: '2026-06-19', end: '2026-06-21', name: '端午节' },
      { start: '2026-09-25', end: '2026-09-27', name: '中秋节' },
      { start: '2026-10-01', end: '2026-10-07', name: '国庆节' },
    ]);
  });

  it('解析出全部 6 个调休补班日', () => {
    const result = parseNoticeText(REAL_2026_NOTICE, 2026);
    expect(result.makeupWork.sort()).toEqual(
      [
        '2026-01-04',
        '2026-02-14',
        '2026-02-28',
        '2026-05-09',
        '2026-09-20',
        '2026-10-10',
      ].sort(),
    );
  });

  it('不会把放假区间里的日期误判成补班日', () => {
    const result = parseNoticeText(REAL_2026_NOTICE, 2026);
    for (const holiday of result.holidays) {
      for (const date of result.makeupWork) {
        expect(date < holiday.start || date > holiday.end).toBe(true);
      }
    }
  });

  it('正文重复出现时只解析出一份', () => {
    // gov.cn 的页面把正文渲染了两次（桌面版 + 移动版容器）。
    const result = parseNoticeText(REAL_2026_NOTICE + REAL_2026_NOTICE, 2026);
    expect(result.holidays).toHaveLength(7);
    expect(result.makeupWork).toHaveLength(6);
  });

  it('解析单日假期（2027 年起端午/中秋只放 1 天，公告无「至」字）', () => {
    const notice2027 =
      '一、元旦： 1月1日（周五）至3日（周日）放假，共3天。' +
      '二、春节： 2月5日（农历除夕、周五）至13日（农历正月初八、周六）放假调休，共9天。1月31日（周日）、2月14日（周日）上班。' +
      '三、清明节： 4月3日（周六）至5日（周一）放假，共3天。' +
      '四、劳动节： 5月1日（周六）至5日（周三）放假调休，共5天。5月8日（周六）上班。' +
      '五、端午节： 6月9日（周三）放假，共1天。' +
      '六、中秋节： 9月15日（周三）放假，共1天。' +
      '七、国庆节： 10月1日（周五）至7日（周四）放假调休，共7天。9月26日（周日）、10月9日（周六）上班。';
    const result = parseNoticeText(notice2027, 2027);
    expect(result.holidays).toHaveLength(7);
    expect(result.holidays).toContainEqual({ start: '2027-06-09', end: '2027-06-09', name: '端午节' });
    expect(result.holidays).toContainEqual({ start: '2027-09-15', end: '2027-09-15', name: '中秋节' });
    expect(result.makeupWork.sort()).toEqual(
      ['2027-01-31', '2027-02-14', '2027-05-08', '2027-09-26', '2027-10-09'].sort(),
    );
    expect(result.makeupHoliday?.['2027-09-26']).toBe('国庆节');
  });
});
