'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchCurrentUser } from '@/lib/authClient';
import { FALLBACK_MAJOR_GROUPS } from './majorGroupsFallback';
import type {
  ExamCell,
  MajorGroupOption,
  RankStrategy,
  SelectionMode,
  SubjectId,
  SubjectRecommendationResult,
} from './types';
import {
  cellKey,
  clearSubjectsDraft,
  createEmptyCells,
  loadSubjectsDraft,
  MAX_EXAMS,
  MAX_TARGET_GROUPS,
  saveSubjectsDraft,
  SUBJECTS,
} from './utils';

interface RequirementsResponse {
  data?: {
    subjects?: Array<{
      id?: unknown;
      name?: unknown;
      discipline?: unknown;
      careers?: unknown;
    }>;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function useSubjectRecommendation() {
  const [mode, setMode] = useState<SelectionMode>('3+1+2');
  const [firstChoice, setFirstChoice] = useState<'physics' | 'history'>('physics');
  const [cells, setCells] = useState<Record<string, ExamCell[]>>(() => createEmptyCells());
  const [examCount, setExamCount] = useState(1);
  const [rankStrategy, setRankStrategy] = useState<RankStrategy>('average');
  const [defaultCount, setDefaultCount] = useState('1000');
  const [targets, setTargets] = useState<string[]>([]);
  const [majorGroups, setMajorGroups] = useState<readonly MajorGroupOption[]>(FALLBACK_MAJOR_GROUPS);
  const [result, setResult] = useState<SubjectRecommendationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidCells, setInvalidCells] = useState<Record<string, boolean>>({});
  const [birthDate, setBirthDate] = useState('');
  const [birthHour, setBirthHour] = useState('');
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const skipNextSaveRef = useRef(false);

  // 登录态只影响保存按钮。
  useEffect(() => {
    let cancelled = false;
    void fetchCurrentUser()
      .then((user) => {
        if (!cancelled) setSignedIn(user !== null);
      })
      .catch(() => {
        if (!cancelled) setSignedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 专业大类从公开接口拉取（含学科门类与就业方向），失败时用本地兜底数据。
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/v1/subjects/requirements', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: RequirementsResponse | null) => {
        if (cancelled) return;
        const items = body?.data?.subjects;
        if (!Array.isArray(items)) return;
        const mapped: MajorGroupOption[] = [];
        for (const item of items) {
          if (!isRecord(item)) continue;
          if (typeof item.id !== 'string' || typeof item.name !== 'string') continue;
          mapped.push({
            id: item.id,
            name: item.name,
            discipline: typeof item.discipline === 'string' ? item.discipline : '其他',
            careers: typeof item.careers === 'string' ? item.careers : undefined,
          });
        }
        if (mapped.length > 0) setMajorGroups(mapped);
      })
      .catch(() => {
        // 接口不可用时继续使用兜底数据
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 读取本地草稿。
  useEffect(() => {
    const draft = loadSubjectsDraft();
    if (draft) {
      if (draft.mode) setMode(draft.mode);
      if (draft.firstChoice) setFirstChoice(draft.firstChoice);
      if (draft.rankStrategy) setRankStrategy(draft.rankStrategy);
      if (draft.defaultCount !== undefined) setDefaultCount(draft.defaultCount);
      if (draft.targets) setTargets(draft.targets);
      if (draft.cells) setCells(draft.cells);
      if (draft.examCount) setExamCount(draft.examCount);
      if (draft.birthDate !== undefined) setBirthDate(draft.birthDate);
      if (draft.birthHour !== undefined) setBirthHour(draft.birthHour);
      if (
        draft.cells ||
        draft.targets ||
        draft.defaultCount !== undefined ||
        draft.examCount ||
        draft.birthDate ||
        draft.birthHour
      ) {
        setDraftSavedAt(Date.now());
      }
    }
    setDraftLoaded(true);
  }, []);

  // 自动保存草稿（400ms 防抖）。
  useEffect(() => {
    if (!draftLoaded) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveSubjectsDraft({
        mode,
        firstChoice,
        rankStrategy,
        defaultCount,
        targets,
        cells,
        examCount,
        birthDate,
        birthHour,
      });
      setDraftSavedAt(Date.now());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    draftLoaded,
    mode,
    firstChoice,
    rankStrategy,
    defaultCount,
    targets,
    cells,
    examCount,
    birthDate,
    birthHour,
  ]);

  const setCell = useCallback(
    (subjectId: SubjectId, examIndex: number, patch: Partial<ExamCell>) => {
      setCells((prev) => {
        const row = [...(prev[subjectId] ?? [])];
        while (row.length < MAX_EXAMS) row.push({ score: '', rank: '' });
        row[examIndex] = { ...(row[examIndex] ?? { score: '', rank: '' }), ...patch };
        return { ...prev, [subjectId]: row };
      });
      setInvalidCells((prev) => {
        const next = { ...prev };
        if (patch.score !== undefined) delete next[cellKey(subjectId, examIndex, 'score')];
        if (patch.rank !== undefined) delete next[cellKey(subjectId, examIndex, 'rank')];
        return next;
      });
      setError(null);
    },
    [],
  );

  const addExam = useCallback(() => {
    setExamCount((count) => Math.min(count + 1, MAX_EXAMS));
  }, []);

  const removeExam = useCallback(() => {
    // updater 必须为纯函数：先算出新场次数与被删除列，再分别更新 state。
    const next = Math.max(1, examCount - 1);
    const removedIndex = examCount - 1;
    setExamCount(next);
    setCells((prev) => {
      const updated: Record<string, ExamCell[]> = {};
      for (const subject of SUBJECTS) {
        const row = [...(prev[subject.id] ?? [])];
        while (row.length < MAX_EXAMS) row.push({ score: '', rank: '' });
        row[removedIndex] = { score: '', rank: '' };
        updated[subject.id] = row;
      }
      return updated;
    });
    setInvalidCells({});
  }, [examCount]);

  const toggleTarget = useCallback(
    (id: string) => {
      setError(null);
      if (targets.includes(id)) {
        setTargets(targets.filter((item) => item !== id));
        return;
      }
      if (targets.length >= MAX_TARGET_GROUPS) {
        setError(`最多选择 ${MAX_TARGET_GROUPS} 个目标专业类`);
        return;
      }
      setTargets([...targets, id]);
    },
    [targets],
  );

  const clearTargets = useCallback(() => setTargets([]), []);

  const examLabels = useMemo(
    () => Array.from({ length: examCount }, (_, i) => `第 ${i + 1} 次`),
    [examCount],
  );

  const filledSubjectCount = useMemo(
    () =>
      SUBJECTS.filter((subject) =>
        (cells[subject.id] ?? [])
          .slice(0, examCount)
          .some((cell) => cell.rank.trim() || cell.score.trim()),
      ).length,
    [cells, examCount],
  );

  /** 校验表单并标红不合法输入；通过返回 null。 */
  const validate = useCallback((): string | null => {
    const candidateCount = Number(defaultCount);
    if (
      !Number.isInteger(candidateCount) ||
      candidateCount < 1 ||
      candidateCount > 2_000_000
    ) {
      return '全校参考人数必须为 1–2,000,000 的整数';
    }

    const nextInvalid: Record<string, boolean> = {};
    let hasAnyInput = false;
    let firstError: string | null = null;

    for (const subject of SUBJECTS) {
      const row = cells[subject.id] ?? [];
      for (let examIndex = 0; examIndex < examCount; examIndex += 1) {
        const cell = row[examIndex] ?? { score: '', rank: '' };
        const scoreText = cell.score.trim();
        const rankText = cell.rank.trim();
        if (!scoreText && !rankText) continue;
        hasAnyInput = true;

        if (scoreText) {
          const score = Number(scoreText);
          if (!Number.isFinite(score) || score < 0 || score > 1500) {
            nextInvalid[cellKey(subject.id, examIndex, 'score')] = true;
            firstError ??= `${subject.name}第 ${examIndex + 1} 次分数应在 0–1500 之间`;
          }
        }
        if (rankText) {
          const rank = Number(rankText);
          if (!Number.isInteger(rank) || rank < 1 || rank > 2_000_000) {
            nextInvalid[cellKey(subject.id, examIndex, 'rank')] = true;
            firstError ??= `${subject.name}第 ${examIndex + 1} 次位次应为 1–2,000,000 的整数`;
          } else if (rank > candidateCount) {
            nextInvalid[cellKey(subject.id, examIndex, 'rank')] = true;
            firstError ??= `${subject.name}第 ${examIndex + 1} 次位次不能大于全校参考人数（${candidateCount}）`;
          }
        }
      }
    }

    setInvalidCells(nextInvalid);
    if (!hasAnyInput) return '请至少填写一个科目的位次或分数，再生成选科推荐';
    return firstError;
  }, [cells, defaultCount, examCount]);

  async function run(withBazi: boolean): Promise<boolean> {
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return false;
    }
    setBusy(true);
    try {
      const subjects = SUBJECTS.map((subject) => {
        const row = cells[subject.id] ?? [];
        return {
          subjectId: subject.id,
          exams: row
            .slice(0, examCount)
            .filter((cell) => cell.rank.trim() || cell.score.trim())
            .map((cell) => ({
              score: cell.score.trim() ? Number(cell.score) : null,
              rank: cell.rank.trim() ? Number(cell.rank) : null,
            })),
          candidateCount: null,
        };
      }).filter((subject) => subject.exams.length > 0);

      const res = await fetch('/api/v1/subjects/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          firstChoice: mode === '3+1+2' ? firstChoice : undefined,
          subjects,
          rankStrategy,
          defaultCandidateCount: Number(defaultCount) || undefined,
          targetGroups: targets.length > 0 ? targets : undefined,
          bazi:
            withBazi && birthDate
              ? { date: birthDate, hour: birthHour.trim() ? Number(birthHour) : null }
              : null,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: SubjectRecommendationResult;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `计算失败（${res.status}）`);
      }
      setResult(body.data);
      return true;
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : '计算失败');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const resetAll = useCallback(() => {
    skipNextSaveRef.current = true;
    clearSubjectsDraft();
    setMode('3+1+2');
    setFirstChoice('physics');
    setCells(createEmptyCells());
    setExamCount(1);
    setRankStrategy('average');
    setDefaultCount('1000');
    setTargets([]);
    setResult(null);
    setError(null);
    setInvalidCells({});
    setBirthDate('');
    setBirthHour('');
    setDraftSavedAt(null);
  }, []);

  return {
    mode,
    setMode,
    firstChoice,
    setFirstChoice,
    cells,
    setCell,
    examCount,
    addExam,
    removeExam,
    rankStrategy,
    setRankStrategy,
    defaultCount,
    setDefaultCount,
    targets,
    toggleTarget,
    clearTargets,
    majorGroups,
    result,
    busy,
    error,
    setError,
    invalidCells,
    birthDate,
    setBirthDate,
    birthHour,
    setBirthHour,
    signedIn,
    examLabels,
    filledSubjectCount,
    draftSavedAt,
    run,
    resetAll,
  };
}
