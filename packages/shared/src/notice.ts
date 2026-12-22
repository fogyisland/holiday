/**
 * 国务院办公厅节假日安排公告的解析。
 *
 * 放在 `shared` 是因为**采集器（CLI）和 API 的「假日刷新」都要用同一套解析**——
 * 两边各写一份，迟早会在某个格式变化上给出不同的答案。
 *
 * 真实公告的写法（2026 年为例）：
 *
 * ```
 * 一、元旦：1月1日（周四）至3日（周六）放假调休，共3天。1月4日（周日）上班。
 * 二、春节：2月15日（农历腊月二十八、周日）至23日（农历正月初七、周一）放假调休，共9天。
 *          2月14日（周六）、2月28日（周六）上班。
 * ```
 *
 * 三处细节必须对上，否则一条都匹配不到：
 * 1. 节日名在前面：`元、` 序号 + 名称 + 全角冒号；
 * 2. 日期后面带**星期或农历标注**：`1月1日（周四）`；
 * 3. "至" 与前一个日期之间隔着那个括号，所以 "日至" 不能相邻。
 */

export interface ParsedHoliday {
  start: string;
  end: string;
  name: string;
}

export interface ParsedNotice {
  holidays: ParsedHoliday[];
  makeupWork: string[];
  /**
   * 每个补班日所属的假期名（如 2026-09-20 → 国庆节）。
   *
   * 公告按「一、元旦：… 二、春节：…」分节，补班日写在其对应假期那一节的
   * 句子末尾（`9月20日（周日）、10月10日（周六）上班` 紧跟在国庆节一节里）。
   * 只靠「离哪段假期最近」会把 9 月 20 日误判成中秋节（离 9/25 更近），
   * 因此解析时按章节归属记录。日期键对应 `makeupWork` 中的日期。
   */
  makeupHoliday?: Record<string, string>;
}

/**
 * 主格式（带名称 + 带星期标注）：
 * `([一-龥]{2,5})[：:] (\d+)月(\d+)日（…）? 至 ((\d+)月)?(\d+)日（…）? …放假`
 */
const HOLIDAY_NAMED_RE =
  /([一-龥]{2,5})[：:]\s*(\d+)月(\d+)日(?:（[^）]*）)?\s*至\s*(?:(\d+)月)?(\d+)日(?:（[^）]*）)?\s*[^，。；]*?放假/g;

/**
 * 备用格式：简化写法 `10月1日至7日放假调休`（无名称、无星期标注）。
 */
const HOLIDAY_PLAIN_RE = /(\d+)月(\d+)日至(?:(\d+)月)?(\d+)日[^，。；]*?放假/g;

/**
 * 单日假期：`端午节：6月9日（周三）放假，共1天`（2027 年起端午/中秋只放 1 天）。
 *
 * 没有「至」字，前面的两条正则都匹配不到；不补这一条，公告里这两段假期会
 * 被静默丢掉，只剩规则引擎推算结果（source 退化成 computed）。
 */
const HOLIDAY_SINGLE_NAMED_RE =
  /([一-龥]{2,5})[：:]\s*(\d+)月(\d+)日(?:（[^）]*）)?\s*放假/g;
const HOLIDAY_SINGLE_PLAIN_RE = /(\d+)月(\d+)日(?:（[^）]*）)?\s*放假/g;

/**
 * 补班日：`(\d+)月(\d+)日（星期X）`。
 *
 * "上班"往往只出现在逗号分隔列表的**最后**一个日期之后
 * （`9月20日（周日）、10月10日（周六）上班`），所以不能要求"上班"紧跟括号，
 * 而是先按句号切句，再在含"上班"的句子里找所有日期。
 */
const MAKEUP_DATE_RE = /(\d+)月(\d+)日（[^）]+）/g;

const HOLIDAY_HINTS: Record<string, string> = {
  '1': '元旦',
  '2': '春节',
  '4': '清明节',
  '5': '劳动节',
  '6': '端午节',
  '9': '中秋节',
  '10': '国庆节',
};

/**
 * 把公告纯文本解析成「假期区段 + 补班日」。
 *
 * 两种写法都可能出现在同一份公告里（不同年份格式不同），
 * 所以两条正则都跑一遍，并按 (名称, 起, 止) 去重。
 */
export function parseNoticeText(text: string, year: number): ParsedNotice {
  const holidays: ParsedHoliday[] = [];
  const seen = new Set<string>();

  const push = (holiday: ParsedHoliday): void => {
    const key = `${holiday.name}|${holiday.start}|${holiday.end}`;
    if (seen.has(key)) return;
    seen.add(key);
    holidays.push(holiday);
  };

  const namedRe = new RegExp(HOLIDAY_NAMED_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = namedRe.exec(text)) !== null) {
    const name = match[1] ?? '';
    const startMonth = Number(match[2]);
    const startDay = Number(match[3]);
    const endMonth = match[4] !== undefined ? Number(match[4]) : startMonth;
    const endDay = Number(match[5]);
    push({
      start: `${year}-${pad(startMonth)}-${pad(startDay)}`,
      end: `${year}-${pad(endMonth)}-${pad(endDay)}`,
      name,
    });
  }

  const plainRe = new RegExp(HOLIDAY_PLAIN_RE.source, 'g');
  while ((match = plainRe.exec(text)) !== null) {
    const startMonth = Number(match[1]);
    const startDay = Number(match[2]);
    const endMonth = match[3] !== undefined ? Number(match[3]) : startMonth;
    const endDay = Number(match[4]);
    push({
      start: `${year}-${pad(startMonth)}-${pad(startDay)}`,
      end: `${year}-${pad(endMonth)}-${pad(endDay)}`,
      name: HOLIDAY_HINTS[String(startMonth)] ?? '法定节假日',
    });
  }

  // 单日假期（无「至」）：`端午节：6月9日（周三）放假，共1天`。
  // 先跑带名称的版本，再跑简化版兜底。
  const singleNamedRe = new RegExp(HOLIDAY_SINGLE_NAMED_RE.source, 'g');
  while ((match = singleNamedRe.exec(text)) !== null) {
    const name = match[1] ?? '';
    const month = Number(match[2]);
    const day = Number(match[3]);
    const iso = `${year}-${pad(month)}-${pad(day)}`;
    push({ start: iso, end: iso, name });
  }
  const singlePlainRe = new RegExp(HOLIDAY_SINGLE_PLAIN_RE.source, 'g');
  while ((match = singlePlainRe.exec(text)) !== null) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    const iso = `${year}-${pad(month)}-${pad(day)}`;
    push({
      start: iso,
      end: iso,
      name: HOLIDAY_HINTS[String(month)] ?? '法定节假日',
    });
  }

  const makeupWork: string[] = [];
  const makeupHoliday: Record<string, string> = {};
  // 章节标题：`一、元旦：` / `七、国庆节：`，记录位置用于把补班日归到所属章节的假期。
  const sectionRe = /([一二三四五六七八九十]+)、\s*([一-龥]{2,5})[：:]/g;
  const sections: Array<{ index: number; name: string }> = [];
  let sectionMatch: RegExpExecArray | null;
  while ((sectionMatch = sectionRe.exec(text)) !== null) {
    const name = sectionMatch[2];
    if (name) sections.push({ index: sectionMatch.index, name });
  }
  const holidayOfPosition = (pos: number): string | null => {
    let name: string | null = null;
    for (const section of sections) {
      if (section.index > pos) break;
      name = section.name;
    }
    return name;
  };

  const sentences = text.split(/[。]/);
  let cursor = 0;
  for (const sentence of sentences) {
    const sentenceStart = cursor;
    cursor += sentence.length + 1; // 加上被切掉的「。」
    if (!sentence.includes('上班')) continue;
    const dateRe = new RegExp(MAKEUP_DATE_RE.source, 'g');
    while ((match = dateRe.exec(sentence)) !== null) {
      const month = Number(match[1]);
      const day = Number(match[2]);
      const iso = `${year}-${pad(month)}-${pad(day)}`;
      if (!makeupWork.includes(iso)) makeupWork.push(iso);
      const holidayName = holidayOfPosition(sentenceStart + match.index);
      if (holidayName) makeupHoliday[iso] = holidayName;
    }
  }

  return { holidays, makeupWork, makeupHoliday };
}

/**
 * 把 HTML 页面压成纯文本，供句式解析使用。
 *
 * 刻意**不引入 HTML 解析库**：这里只需要"去掉标签、保留文字"，
 * 一个正则就够，省下一个依赖，也避免了两条 HTML→文本路径给出不同结果。
 * 代价是处理不了畸形 HTML——但公告页是政府网站发布的规范页面。
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|td|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{2,}/g, '\n');
}

/** HTML → 公告结构。 */
export function parseNoticeHtml(html: string, year: number): ParsedNotice {
  return parseNoticeText(htmlToText(html), year);
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}
