import type { Sheet } from './spreadsheet';

/**
 * 把 Excel/CSV 的一張表变成排班用的**人员名单**。
 *
 * 列的对应关系靠表头关键词自动识别，识别不到就退回位置约定
 * （A 列姓名、B 列岗位、C 列周休、D 列最多连上、E 列不可上班日期）。
 *
 * 识别与解析都放在这里而不是组件里，是为了能直接测——
 * 「Excel 里写「周日」怎么解析成 0」这种事，测组件很费劲。
 */

/** 名单里的每一列对应什么。 */
export type StaffColumn =
  | 'name'
  | 'role'
  | 'restDays'
  | 'maxConsecutive'
  | 'unavailableDates';

export const STAFF_COLUMNS: readonly StaffColumn[] = [
  'name',
  'role',
  'restDays',
  'maxConsecutive',
  'unavailableDates',
];

export const COLUMN_LABELS: Record<StaffColumn, string> = {
  name: '姓名',
  role: '岗位',
  restDays: '每周休息（星期）',
  maxConsecutive: '最多连上天数',
  unavailableDates: '不可上班日期',
};

/** 表头关键词 → 列。 */
const HEADER_KEYWORDS: Record<StaffColumn, string[]> = {
  name: ['姓名', '名字', '员工', '人员', 'name', '员工姓名'],
  role: ['岗位', '角色', '职位', '职务', 'role', 'position'],
  restDays: ['周休', '休息', '固定休息', '休息日', 'rest', 'weekoff'],
  maxConsecutive: ['连上', '连续', '最大连续', 'consecutive'],
  unavailableDates: ['不可', '请假', '休假', '排除', '缺勤', 'unavailable'],
};

/** 默认列序（识别不到表头时用）。 */
const DEFAULT_COLUMNS: Record<StaffColumn, number> = {
  name: 0,
  role: 1,
  restDays: 2,
  maxConsecutive: 3,
  unavailableDates: 4,
};

/** 排班用的人员条目。 */
export interface ImportedStaff {
  id: string;
  name: string;
  role: string;
  weeklyRestDays: number[];
  maxConsecutiveDays: number;
  unavailableDates: string[];
}

/** 根据表头识别各列的位置。 */
export function detectColumns(header: string[]): Record<StaffColumn, number> {
  const mapping = { ...DEFAULT_COLUMNS };
  const used = new Set<number>();

  header.forEach((cell, index) => {
    const text = cell.trim().toLowerCase();
    if (!text) return;
    for (const column of STAFF_COLUMNS) {
      if (mapping[column] !== index) continue; // 已经被别的列占了
      if (used.has(index)) continue;
      const hit = HEADER_KEYWORDS[column].some(
        (keyword) => text.includes(keyword.toLowerCase()),
      );
      if (hit) {
        mapping[column] = index;
        used.add(index);
        return;
      }
    }
  });

  // 表头里没识别出来的列，保留默认值（若默认值已被占用则置为 -1 表示无）。
  for (const column of STAFF_COLUMNS) {
    if (!used.has(mapping[column]) && used.has(DEFAULT_COLUMNS[column])) {
      mapping[column] = -1;
    }
  }
  return mapping;
}

/** 星期几的各种写法 → 0–6（0 = 周日）。 */
export function parseWeekdays(value: string): number[] {
  const text = value.trim();
  if (!text) return [];

  const digits: Record<string, number> = {
    日: 0,
    天: 0,
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
  };

  const tokens = text
    .split(/[,，;；\s/、|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const out = new Set<number>();
  for (const token of tokens) {
    if (token.includes('周末')) {
      out.add(0);
      out.add(6);
      continue;
    }
    if (/^[0-6]$/.test(token)) {
      out.add(Number(token));
      continue;
    }
    for (const [char, index] of Object.entries(digits)) {
      if (token.includes(char)) {
        out.add(index);
        break;
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** 一串日期 → 规范化成 `YYYY-MM-DD`。
 *
 * 分隔符里**不能有 `/`**：`2026/10/2` 本身就是一个日期写法，
 * 按斜杠切会把它切成三段。
 */
export function parseDates(value: string): string[] {
  return value
    .split(/[,，;；\s、|]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((token) => {
      const match = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/.exec(token);
      if (!match) return '';
      const [, y, m, d] = match;
      return `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
    })
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
}

/**
 * 表格 → 人员名单。
 *
 * `skipHeader` 为 true 时跳过第一行（表头）。
 */
export function sheetToStaff(
  sheet: Sheet,
  mapping: Record<StaffColumn, number>,
  skipHeader = true,
): ImportedStaff[] {
  const rows = skipHeader ? sheet.slice(1) : sheet;
  const out: ImportedStaff[] = [];

  rows.forEach((row, index) => {
    const cell = (column: StaffColumn): string => {
      const position = mapping[column];
      if (position < 0) return '';
      return (row[position] ?? '').trim();
    };

    const name = cell('name');
    if (!name) return;

    const maxConsecutiveRaw = cell('maxConsecutive');
    const maxConsecutive = Number(maxConsecutiveRaw);
    out.push({
      id: `imp${index + 1}`,
      name,
      role: cell('role'),
      weeklyRestDays: parseWeekdays(cell('restDays')),
      maxConsecutiveDays:
        Number.isFinite(maxConsecutive) && maxConsecutive > 0 ? Math.floor(maxConsecutive) : 6,
      unavailableDates: parseDates(cell('unavailableDates')),
    });
  });

  return out;
}

/** 把列号转成 Excel 的列字母（A、B、…、AA）。 */
export function columnLetter(index: number): string {
  let letter = '';
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode(65 + (n % 26)) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}
