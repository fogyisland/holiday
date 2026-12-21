import type { CurriculumSubject } from '@holiday/shared';
import type { Sheet } from './spreadsheet';

/**
 * 从 Excel/CSV 导入排课数据。
 *
 * 支持两种表格形状：
 *
 * **班级表**（宽表，一行一个班）：
 * ```
 * 班级名称 | 年级 | 语文 | 数学 | 英语 | 体育与健康 | …
 * 三(1)班  | 3    | 6   | 4   | 3   | 3          | …
 * ```
 * 科目列按**表头名称**与课程目录匹配（"外语"/"英语" 都能认），
 * 表头对不上的科目列会被忽略并在导入结果里说明。
 *
 * **教师表**：
 * ```
 * 教师姓名 | 任教学科
 * 张老师   | 语文
 * 李老师   | 数学、英语
 * ```
 */

/** 排课用的班级条目。 */
export interface ImportedClass {
  id: string;
  name: string;
  grade: number;
  weeklyHours: Record<string, number>;
}

/** 排课用的教师条目。 */
export interface ImportedTeacher {
  id: string;
  name: string;
  subjects: string[];
}

/**
 * 科目名的各种写法 → 课程目录里的科目 id。
 *
 * 表头是人写的，"英语 / 外语 / 外语（英语）" 都得认。
 */
const SUBJECT_ALIASES: Record<string, string> = {
  语文: 'chinese',
  数学: 'math',
  英语: 'foreign',
  外语: 'foreign',
  外语英语: 'foreign',
  日语: 'foreign',
  俄语: 'foreign',
  道法: 'moral',
  道德与法治: 'moral',
  品德与法治: 'moral',
  体育: 'pe',
  体育与健康: 'pe',
  音乐: 'art',
  美术: 'art',
  艺术: 'art',
  科学: 'science',
  信息科技: 'it',
  信息技术: 'it',
  历史: 'history',
  地理: 'geography',
  物理: 'physics',
  化学: 'chemistry',
  生物: 'biology',
  生物学: 'biology',
  劳动: 'labor',
  综合实践活动: 'practice',
  政治: 'politics',
  思想政治: 'politics',
  通用技术: 'it',
};

/** 去掉表头里的空白与括号，统一大小写。 */
function normalizeHeader(text: string): string {
  return text
    .replace(/[\s　]/g, '')
    .replace(/[（）()]/g, '')
    .toLowerCase();
}

/**
 * 表头里的科目名 → 课程目录里的科目 id。
 *
 * 先精确匹配，再匹配「表头包含科目名」的情况（如 "语文(统编)"）。
 */
export function matchSubject(
  header: string,
  catalog: readonly CurriculumSubject[],
): string | null {
  const normalized = normalizeHeader(header);
  if (!normalized) return null;

  const direct = SUBJECT_ALIASES[normalized];
  if (direct) return direct;

  for (const [alias, id] of Object.entries(SUBJECT_ALIASES)) {
    if (normalized.includes(normalizeHeader(alias))) return id;
  }
  // 课程目录里的全名（"艺术（音乐·美术）" → "艺术"）
  for (const subject of catalog) {
    const short = normalizeHeader(subject.name).split(/[（(]/)[0] ?? '';
    if (short && normalized.includes(short)) return subject.id;
  }
  return null;
}

/** 班级表的解析结果。 */
export interface ClassSheetResult {
  classes: ImportedClass[];
  /** 表头里认出来但目录里没有的科目（会被人忽略）。 */
  unknownSubjects: string[];
  /** 认出来并用上的科目列。 */
  mappedSubjects: string[];
  /**
   * 必需列没找到时的说明（如「班级名称」）。
   *
   * 非空表示这份表**没法用**：调用方要明确告诉用户缺哪一列，
   * 而不是拿别的列凑合。
   */
  missingColumns: string[];
}

/**
 * 班级表的列映射。
 *
 * 值是列下标；用户在导入预览里手动选过的列优先于表头关键词的自动识别，
 * 这样表头写得再离谱（"教学任务"）也能在预览里手动指对列。
 */
export interface ClassColumnMapping {
  name?: number;
  grade?: number;
}

/** 教师表的列映射。 */
export interface TeacherColumnMapping {
  name?: number;
  subjects?: number;
}

/**
 * 班级表 → 班级列表。
 *
 * 宽表：一行一个班，科目列的表头是科目名。
 */
export function sheetToClasses(
  sheet: Sheet,
  catalog: readonly CurriculumSubject[],
  mapping?: ClassColumnMapping,
): ClassSheetResult {
  const unknownSubjects: string[] = [];
  const mappedSubjects: string[] = [];
  const missingColumns: string[] = [];
  if (sheet.length === 0) {
    return { classes: [], unknownSubjects, mappedSubjects, missingColumns };
  }

  const header = sheet[0]!;
  const nameIndex = resolveColumn(
    header,
    ['班级名称', '班级', '班名', 'class', 'classname'],
    mapping?.name,
  );
  const gradeIndex = resolveColumn(header, ['年级', 'grade'], mapping?.grade);

  // 班级名称是必需列。找不到就整份表作废——以前这里会退回第 0 列，
  // 于是每行都读成空行，用户只看到一句没头没尾的「没有读到有效的班级行」。
  if (nameIndex < 0) {
    missingColumns.push('班级名称');
    return { classes: [], unknownSubjects, mappedSubjects, missingColumns };
  }

  // 科目列：除姓名/年级列外，其余都当科目候选
  const subjectColumns = new Map<number, string>();
  header.forEach((cell, index) => {
    if (index === nameIndex || index === gradeIndex) return;
    const id = matchSubject(cell, catalog);
    if (id) {
      subjectColumns.set(index, id);
      if (!mappedSubjects.includes(id)) mappedSubjects.push(id);
    } else if (cell.trim()) {
      unknownSubjects.push(cell.trim());
    }
  });

  const classes: ImportedClass[] = [];
  for (let r = 1; r < sheet.length; r++) {
    const row = sheet[r]!;
    const name = (row[nameIndex] ?? '').trim();
    if (!name) continue;

    const weeklyHours: Record<string, number> = {};
    for (const [index, subjectId] of subjectColumns) {
      const hours = Number((row[index] ?? '').trim());
      if (Number.isFinite(hours) && hours > 0) {
        weeklyHours[subjectId] = Math.floor(hours);
      }
    }

    const gradeRaw = gradeIndex >= 0 ? Number((row[gradeIndex] ?? '').trim()) : NaN;
    classes.push({
      id: `imp${r}`,
      name,
      grade: Number.isFinite(gradeRaw) && gradeRaw > 0 ? Math.floor(gradeRaw) : 1,
      weeklyHours,
    });
  }

  return { classes, unknownSubjects, mappedSubjects, missingColumns };
}

/** 教师表的解析结果。 */
export interface TeacherSheetResult {
  teachers: ImportedTeacher[];
  unknownSubjects: string[];
  /**
   * 必需列没找到时的说明（如「任教学科」）。
   *
   * 非空表示这份表**没法用**。
   */
  missingColumns: string[];
}

/** 教师表 → 教师列表。 */
export function sheetToTeachers(
  sheet: Sheet,
  catalog: readonly CurriculumSubject[],
  mapping?: TeacherColumnMapping,
): TeacherSheetResult {
  const unknownSubjects: string[] = [];
  const missingColumns: string[] = [];
  if (sheet.length === 0) {
    return { teachers: [], unknownSubjects, missingColumns };
  }

  const header = sheet[0]!;
  const nameIndex = resolveColumn(
    header,
    ['教师姓名', '教师', '姓名', 'teacher', 'name'],
    mapping?.name,
  );
  const subjectsIndex = resolveColumn(
    header,
    ['任教学科', '任教', '科目', '学科', 'subjects', 'subject'],
    mapping?.subjects,
  );

  // 缺列就别导。旧实现里找不到时一律退回第 0 列，
  // 于是「任教学科」取到的是教师姓名——科目全匹配不上，
  // 还给出「这些科目没认出来：王老师、李老师…」这种把人说成科目的提示。
  if (nameIndex < 0) missingColumns.push('教师姓名');
  if (subjectsIndex < 0) missingColumns.push('任教学科');
  if (missingColumns.length > 0) {
    return { teachers: [], unknownSubjects, missingColumns };
  }

  const teachers: ImportedTeacher[] = [];
  for (let r = 1; r < sheet.length; r++) {
    const row = sheet[r]!;
    const name = (row[nameIndex] ?? '').trim();
    if (!name) continue;

    const rawSubjects = (row[subjectsIndex] ?? '').trim();
    const subjects: string[] = [];
    for (const token of rawSubjects.split(/[,，;；、\s/|+]+/).filter(Boolean)) {
      const id = matchSubject(token, catalog);
      if (id) {
        if (!subjects.includes(id)) subjects.push(id);
      } else {
        unknownSubjects.push(token);
      }
    }
    teachers.push({ id: `imp${r}`, name, subjects });
  }

  return { teachers, unknownSubjects, missingColumns };
}

/**
 * 取一列的下标。
 *
 * - 用户在导入预览里手动选过（`explicit >= 0`）就听用户的；
 * - 否则按表头关键词自动找。
 */
function resolveColumn(header: string[], keywords: string[], explicit?: number): number {
  if (explicit !== undefined && explicit >= 0) return explicit;
  return findColumn(header, keywords);
}

/**
 * 在表头里找第一个命中的列。
 *
 * **找不到时返回 -1**（而不是 0）：返回 0 等于把「第一列」当成这一列，
 * 调用方就会拿着别的列的数据当这一列用——教师表里会把姓名当成任教学科。
 */
function findColumn(header: string[], keywords: string[]): number {
  for (let index = 0; index < header.length; index++) {
    const cell = normalizeHeader(header[index] ?? '');
    if (!cell) continue;
    for (const keyword of keywords) {
      if (cell.includes(normalizeHeader(keyword))) return index;
    }
  }
  return -1;
}
