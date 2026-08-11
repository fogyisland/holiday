export interface ParsedHoliday {
  start: string;
  end: string;
  name: string;
}

export interface ParsedNotice {
  holidays: ParsedHoliday[];
  makeupWork: string[];
}

// Match "X月X日至[X月]Y日...放假调休"
// - Cross-month: 1月1日至2月5日
// - Same-month:  10月1日至8日  (group 3 is undefined; reuse group 1 for end month)
const HOLIDAY_RE = /(\d+)月(\d+)日至(?:(\d+)月)?(\d+)日[^，。]*?放假调休/g;
// Match a single "X月X日（星期X）" within a sentence that contains "上班".
// "上班" may sit only after the last date in a comma-separated list, so we
// first split by sentence and then find every date inside any sentence that
// has 上班. Using [^）]+ to allow multi-char Chinese weekday like "星期六".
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
 * Parse plain-text holiday notice into structured holidays + makeup work days.
 *
 * Fixes vs. brief:
 *  - HOLIDAY_RE uses an optional second month group so that same-month ranges
 *    (e.g. "10月1日至8日") match. The brief's regex required both month groups
 *    and so failed on every same-month notice.
 *  - MAKEUP extraction: brief's regex /(\d+)月(\d+)日（[一-龥]）\s*上班/ only
 *    matches the *last* date in a comma-separated list because it requires
 *    `上班` to immediately follow the closing paren. Real notices write
 *    "10月8日（星期六）、10月9日（星期日）上班" with a single 上班 at the end.
 *    We instead split into sentences, then for any sentence containing 上班,
 *    pull out every X月X日（weekday） pattern. Character class for the
 *    weekday changed from [一-龥] to [^）]+ so multi-char labels like
 *    "星期六" match.
 *  - Each regex is reset to a fresh state before exec() so this function is
 *    safe to call multiple times in the same process.
 */
export function parseNoticeText(text: string, year: number): ParsedNotice {
  const holidays: ParsedHoliday[] = [];

  const holidayRe = new RegExp(HOLIDAY_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = holidayRe.exec(text)) !== null) {
    const startMonth = Number(match[1]);
    const startDay = Number(match[2]);
    const endMonth = match[3] !== undefined ? Number(match[3]) : startMonth;
    const endDay = Number(match[4]);
    holidays.push({
      start: `${year}-${pad(startMonth)}-${pad(startDay)}`,
      end: `${year}-${pad(endMonth)}-${pad(endDay)}`,
      name: HOLIDAY_HINTS[String(startMonth)] ?? '法定节假日',
    });
  }

  const makeupWork: string[] = [];
  const sentences = text.split(/[。]/);
  for (const sentence of sentences) {
    if (!sentence.includes('上班')) continue;
    const dateRe = new RegExp(MAKEUP_DATE_RE.source, 'g');
    while ((match = dateRe.exec(sentence)) !== null) {
      const month = Number(match[1]);
      const day = Number(match[2]);
      const iso = `${year}-${pad(month)}-${pad(day)}`;
      if (!makeupWork.includes(iso)) makeupWork.push(iso);
    }
  }

  return { holidays, makeupWork };
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}
