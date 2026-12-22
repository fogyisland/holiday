import type { ExamCell, SubjectId, SubjectsDraft } from './types';

export const MAX_EXAMS = 6;
export const MAX_TARGET_GROUPS = 20;

export const SUBJECTS: ReadonlyArray<{ id: SubjectId; name: string }> = [
  { id: 'physics', name: '物理' },
  { id: 'chemistry', name: '化学' },
  { id: 'biology', name: '生物' },
  { id: 'politics', name: '政治' },
  { id: 'history', name: '历史' },
  { id: 'geography', name: '地理' },
];

export function subjectName(id: SubjectId): string {
  return SUBJECTS.find((subject) => subject.id === id)?.name ?? id;
}

export function createEmptyCells(): Record<string, ExamCell[]> {
  return Object.fromEntries(
    SUBJECTS.map((subject) => [
      subject.id,
      Array.from({ length: MAX_EXAMS }, () => ({ score: '', rank: '' })),
    ]),
  );
}

export function cellKey(subjectId: SubjectId, examIndex: number, field: 'score' | 'rank'): string {
  return `${subjectId}:${examIndex}:${field}`;
}

const DRAFT_KEY = 'holiday_subjects_draft_v1';

function isStringRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 读取本地草稿；结构不合法或损坏时返回 null，不影响正常使用。 */
export function loadSubjectsDraft(): Partial<SubjectsDraft> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStringRecord(parsed)) return null;
    const draft: Partial<SubjectsDraft> = {};
    if (parsed.mode === '3+3' || parsed.mode === '3+1+2') draft.mode = parsed.mode;
    if (parsed.firstChoice === 'physics' || parsed.firstChoice === 'history') {
      draft.firstChoice = parsed.firstChoice;
    }
    if (
      parsed.rankStrategy === 'best' ||
      parsed.rankStrategy === 'latest' ||
      parsed.rankStrategy === 'average'
    ) {
      draft.rankStrategy = parsed.rankStrategy;
    }
    if (typeof parsed.defaultCount === 'string' && parsed.defaultCount.length <= 12) {
      draft.defaultCount = parsed.defaultCount;
    }
    if (
      Array.isArray(parsed.targets) &&
      parsed.targets.length <= MAX_TARGET_GROUPS &&
      parsed.targets.every((item) => typeof item === 'string')
    ) {
      draft.targets = parsed.targets as string[];
    }
    if (isStringRecord(parsed.cells)) {
      const cells: Record<string, ExamCell[]> = {};
      for (const subject of SUBJECTS) {
        const row = parsed.cells[subject.id];
        if (!Array.isArray(row)) continue;
        cells[subject.id] = Array.from({ length: MAX_EXAMS }, (_, index) => {
          const cell = row[index];
          if (!isStringRecord(cell)) return { score: '', rank: '' };
          return {
            score: typeof cell.score === 'string' ? cell.score.slice(0, 12) : '',
            rank: typeof cell.rank === 'string' ? cell.rank.slice(0, 12) : '',
          };
        });
      }
      if (Object.keys(cells).length > 0) draft.cells = cells;
    }
    if (
      typeof parsed.examCount === 'number' &&
      Number.isInteger(parsed.examCount) &&
      parsed.examCount >= 1 &&
      parsed.examCount <= MAX_EXAMS
    ) {
      draft.examCount = parsed.examCount;
    }
    if (typeof parsed.birthDate === 'string' && parsed.birthDate.length <= 10) {
      draft.birthDate = parsed.birthDate;
    }
    if (typeof parsed.birthHour === 'string' && parsed.birthHour.length <= 2) {
      draft.birthHour = parsed.birthHour;
    }
    return draft;
  } catch {
    return null;
  }
}

export function saveSubjectsDraft(draft: SubjectsDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // localStorage 不可用（隐私模式 / 配额满）时静默降级为仅内存状态
  }
}

export function clearSubjectsDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 忽略存储不可用
  }
}
