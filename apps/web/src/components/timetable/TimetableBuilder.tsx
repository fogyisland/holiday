'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { SpreadsheetImporter } from '@/components/import/SpreadsheetImporter';
import { sheetToClasses, sheetToTeachers } from '@/lib/timetableImport';
import { SaveRecordButton } from '@/components/auth/SaveRecordButton';
import { fetchCurrentUser } from '@/lib/authClient';
import type { CurriculumSubject } from '@holiday/shared';

/**
 * 排课界面。
 *
 * 流程：选学期 → 填班级与课时 → 填教师任课 → 生成课表。
 *
 * 课程与课时参考值来自 `/api/v1/timetable/curriculum`
 * （教育部《义务教育课程方案和课程标准（2022年版）》等官方文件），
 * 但**以学校自己的教学计划为准**——所以每科的周课时都能直接改。
 */

const INPUT_CLASS = cn(
  'w-full rounded border border-season-border bg-season-surface px-3 py-2 text-sm text-season-text',
  FOCUS_RING,
);

const WEEKDAYS = [
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' },
  { value: 0, label: '日' },
];

type Subject = CurriculumSubject;

type Stage = 'primary' | 'junior' | 'senior';

/** 各学段的默认年级（课程目录里的参考课时按这个年级的适用科目给）。 */
const STAGE_DEFAULT_GRADE: Record<Stage, number> = { primary: 3, junior: 8, senior: 10 };

/** 各学段的默认班级名（只在没有任何用户数据时用作示例）。 */
const STAGE_DEFAULT_CLASS_NAME: Record<Stage, string> = {
  primary: '三年级(1)班',
  junior: '八年级(1)班',
  senior: '高一(1)班',
};

/** 学段的中文名。 */
const STAGE_LABEL: Record<Stage, string> = { primary: '小学', junior: '初中', senior: '高中' };

/**
 * 某个年级在课程目录下的**参考课时**（只含该年级适用的科目）。
 *
 * 用它给新学段补上还没填过的课时；用户自己填过的不动。
 */
function defaultHoursFor(grade: number, list: readonly Subject[]): Record<string, number> {
  return Object.fromEntries(
    list
      .filter((s) => grade >= s.grades[0] && grade <= s.grades[1])
      .map((s) => [s.id, s.defaultWeeklyHours]),
  );
}

interface ClassPlan {
  id: string;
  name: string;
  grade: number;
  weeklyHours: Record<string, number>;
}

interface TeacherPlan {
  id: string;
  name: string;
  subjects: string[];
}

interface TimetableResult {
  grid: Record<string, Record<string, Record<string, string>>>;
  issues: Array<{ type: string; classId?: string; message: string }>;
  stats: {
    teachingDays: number;
    totalLessons: number;
    scheduledLessons: number;
    unscheduled: number;
    teacherConflicts: number;
  };
}

export function TimetableBuilder() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [stage, setStage] = useState<Stage>('primary');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [periodsPerDay, setPeriodsPerDay] = useState(8);
  const [classes, setClasses] = useState<ClassPlan[]>([]);
  const [teachers, setTeachers] = useState<TeacherPlan[]>([]);
  const [result, setResult] = useState<TimetableResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * 用户有没有动过班级/教师数据（导入或手工编辑）。
   *
   * 旧实现里学段一变就把 `classes`/`teachers` 整个换回默认示例，
   * 用户从 Excel 导入的班级与教师被无声冲掉，而且毫无提示——
   * 几百行的排课数据说没就没。这里用这个标志区分
   * 「还没人动过 → 可以换默认示例」与「用户已经有数据 → 一个字都不能动」。
   */
  const dataTouchedRef = useRef(false);
  /** 登录态：只有登录用户才给「保存到个人中心」的按钮。 */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  /** 记下「用户已经动过班级/教师数据」。 */
  const markDirty = useCallback(() => {
    dataTouchedRef.current = true;
  }, []);

  // 登录态只影响是否给保存按钮，读一次就够（与顶栏、登录引导条共用同一个请求）。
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

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/v1/timetable/curriculum?stage=${stage}`)
      .then((res) => res.json())
      .then((body: { data?: { subjects?: Subject[] } }) => {
        if (cancelled || !body.data?.subjects) return;
        const list = body.data.subjects;
        setSubjects(list);
        const defaultGrade = STAGE_DEFAULT_GRADE[stage];
        const applicable = list.filter(
          (s) => defaultGrade >= s.grades[0] && defaultGrade <= s.grades[1],
        );
        if (!dataTouchedRef.current) {
          // 还没有用户数据：按当前学段给一份默认班级与教师。
          setClasses([
            {
              id: 'c1',
              name: STAGE_DEFAULT_CLASS_NAME[stage],
              grade: defaultGrade,
              weeklyHours: Object.fromEntries(
                applicable.map((s) => [s.id, s.defaultWeeklyHours]),
              ),
            },
          ]);
          setTeachers([
            {
              id: 't1',
              name: '王老师',
              subjects: applicable.map((s) => s.id),
            },
          ]);
          return;
        }
        // 用户已经有自己的数据：只更新**与学段有关**的部分——
        // 补上新学段科目的参考课时、剔除新学段里已经不存在的科目，
        // 绝不覆盖用户自己填的班级与教师。
        setClasses((prev) =>
          prev.map((c) => ({
            ...c,
            weeklyHours: { ...defaultHoursFor(c.grade, list), ...c.weeklyHours },
          })),
        );
        setTeachers((prev) =>
          prev.map((t) => ({
            ...t,
            subjects: t.subjects.filter((id) => list.some((s) => s.id === id)),
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setError('读取课程目录失败');
      });
    return () => {
      cancelled = true;
    };
  }, [stage]);

  const subjectName = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);

  // 展示用：取第一周的上课日（默认周一到周五）作为一张表。
  const weekDates = useMemo(() => {
    if (!startDate) return [];
    const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
    const base = new Date(Date.UTC(y, m - 1, d));
    const offset = (base.getUTCDay() + 6) % 7; // 周一=0
    base.setUTCDate(base.getUTCDate() - offset);
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(base);
      day.setUTCDate(day.getUTCDate() + i);
      return day.toISOString().slice(0, 10);
    });
    const chosen = days.filter((date) => weekdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay()));
    return chosen.length > 0 ? chosen : days.slice(0, 5);
  }, [startDate, weekdays]);

  const generate = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/timetable/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate,
          endDate,
          weekdays,
          periodsPerDay,
          classes: classes.map((c) => ({
            id: c.id,
            name: c.name,
            grade: c.grade,
            weeklyHours: c.weeklyHours,
          })),
          teachers,
          maxPeriodsPerDay: periodsPerDay,
          allowConsecutiveSameSubject: true,
          maxConsecutiveSameSubject: 2,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: TimetableResult;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        throw new Error(body?.error?.message ?? `排课失败（${res.status}）`);
      }
      setResult(body.data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : '排课失败');
    } finally {
      setBusy(false);
    }
  }, [startDate, endDate, weekdays, periodsPerDay, classes, teachers]);

  /**
   * 恢复成当前学段的默认班级与教师。
   *
   * 这是**唯一**会清掉用户数据的地方，所以必须二次确认——
   * 学段切换已经不再动用户的数据了，想重来只能自己点这个按钮。
   */
  const resetToDefaults = useCallback(() => {
    const confirmed = window.confirm(
      '确定要把班级与教师恢复成当前学段的默认示例吗？导入或手工填写的内容会全部丢失。',
    );
    if (!confirmed) return;
    dataTouchedRef.current = false;
    const defaultGrade = STAGE_DEFAULT_GRADE[stage];
    const applicable = subjects.filter(
      (s) => defaultGrade >= s.grades[0] && defaultGrade <= s.grades[1],
    );
    setClasses([
      {
        id: 'c1',
        name: STAGE_DEFAULT_CLASS_NAME[stage],
        grade: defaultGrade,
        weeklyHours: Object.fromEntries(applicable.map((s) => [s.id, s.defaultWeeklyHours])),
      },
    ]);
    setTeachers([{ id: 't1', name: '王老师', subjects: applicable.map((s) => s.id) }]);
    setResult(null);
    setError(null);
  }, [stage, subjects]);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 rounded-lg border border-season-border bg-season-surface p-5 md:grid-cols-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">学期开始</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">学期结束</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">每天节次</span>
          <input
            type="number"
            min={1}
            max={16}
            value={periodsPerDay}
            onChange={(e) => setPeriodsPerDay(Number(e.target.value))}
            className={INPUT_CLASS}
          />
        </label>
        <div className="text-sm">
          <span className="mb-1 block font-medium">每周上课日</span>
          <div className="flex flex-wrap gap-2 pt-1">
            {WEEKDAYS.map((day) => (
              <label key={day.value} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={weekdays.includes(day.value)}
                  onChange={(e) =>
                    setWeekdays((prev) =>
                      e.target.checked
                        ? [...prev, day.value]
                        : prev.filter((d) => d !== day.value),
                    )
                  }
                />
                {day.label}
              </label>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">班级与课时</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                markDirty();
                setClasses((prev) => {
                  const maxNum = prev.reduce((max, item) => {
                    const n = Number(item.id.replace(/^c/, ''));
                    return Number.isFinite(n) ? Math.max(max, n) : max;
                  }, 0);
                  const next = maxNum + 1;
                  return [
                    ...prev,
                    {
                      id: `c${next}`,
                      name: `班级${next}`,
                      grade: 3,
                      weeklyHours: {},
                    },
                  ];
                });
              }}
              className={cn(
                'rounded border border-season-border px-3 py-1 text-sm transition hover:border-season-accent',
                FOCUS_RING,
              )}
            >
              添加班级
            </button>
            <button
              type="button"
              onClick={() => void generate()}
              disabled={busy || !startDate || !endDate || classes.length === 0}
              className={cn(
                'rounded bg-holiday-legal px-4 py-1.5 text-sm font-semibold text-white transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-60',
                FOCUS_RING,
              )}
            >
              {busy ? '排课中…' : '生成课表'}
            </button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <label className="block max-w-xs text-sm">
            <span className="mb-1 block font-medium">学段（课程目录）</span>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as Stage)}
              className={INPUT_CLASS}
            >
              <option value="primary">小学</option>
              <option value="junior">初中</option>
              <option value="senior">高中</option>
            </select>
          </label>
          <div className="text-xs text-gray-600">
            <p>
              换学段只更新课程目录与参考课时，
              <strong>已经填好的班级与教师会原样保留</strong>。
            </p>
            <button
              type="button"
              onClick={resetToDefaults}
              className={cn(
                'mt-1 rounded border border-season-border px-3 py-1 transition hover:border-holiday-legal hover:text-holiday-legal',
                FOCUS_RING,
              )}
            >
              恢复默认示例
            </button>
          </div>
        </div>

        <div className="mb-4">
          {signedIn ? (
            <SaveRecordButton
              kind="timetable"
              title={`排课方案 ${STAGE_LABEL[stage]} ${startDate || '未填学期开始'} ~ ${endDate || '未填学期结束'}（${classes.length} 个班 · ${teachers.length} 位教师）`}
              input={{ stage, startDate, endDate, weekdays, periodsPerDay, classes, teachers }}
              result={result?.stats ?? null}
            />
          ) : signedIn === false ? (
            <p className="text-xs text-gray-600">登录后可把这份排课方案保存到个人中心。</p>
          ) : null}
        </div>

        <SpreadsheetImporter
          hint="班级表：一行一个班，科目列的表头写科目名（语文/数学/英语…），会按课程目录自动对应。导入会替换当前班级。"
          sample="班级名称 | 年级 | 语文 | 数学 | 英语 | 体育与健康"
          fields={[
            { key: 'name', label: '班级名称', keywords: ['班级名称', '班级', '班名', 'class'], required: true },
            { key: 'grade', label: '年级', keywords: ['年级', 'grade'] },
          ]}
          onConfirm={(sheet, mapping) => {
            const result = sheetToClasses(sheet, subjects, {
              name: mapping.name,
              grade: mapping.grade,
            });
            if (result.missingColumns.length > 0) {
              setError(
                `未找到${result.missingColumns.map((c) => `「${c}」`).join('、')}列，导入已取消：` +
                  '请检查表头，或在导入预览里把对应字段指到正确的列。',
              );
              return;
            }
            if (result.classes.length === 0) {
              setError('没有读到有效的班级行（至少要有班级名称）');
              return;
            }
            markDirty();
            setClasses(result.classes);
            setError(
              result.unknownSubjects.length > 0
                ? `已导入 ${result.classes.length} 个班；这些表头没认出来，已忽略：${result.unknownSubjects.join('、')}`
                : null,
            );
          }}
        />

        <div className="mt-4">
        {classes.map((classPlan, classIndex) => (
          <div key={classPlan.id} className="mb-4 rounded border border-season-border p-3">
            <div className="flex flex-wrap gap-2">
              <input
                value={classPlan.name}
                onChange={(e) => {
                  markDirty();
                  setClasses((prev) =>
                    prev.map((c, i) => (i === classIndex ? { ...c, name: e.target.value } : c)),
                  );
                }}
                className={cn(INPUT_CLASS, 'max-w-48')}
                aria-label="班级名称"
              />
              <label className="flex items-center gap-1 text-sm">
                年级
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={classPlan.grade}
                  onChange={(e) => {
                    markDirty();
                    setClasses((prev) =>
                      prev.map((c, i) =>
                        i === classIndex ? { ...c, grade: Number(e.target.value) } : c,
                      ),
                    );
                  }}
                  className={cn(INPUT_CLASS, 'w-20')}
                />
              </label>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {subjects
                .filter(
                  (s) => classPlan.grade >= s.grades[0] && classPlan.grade <= s.grades[1],
                )
                .map((subject) => (
                  <label key={subject.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate" title={subject.source}>
                      {subject.name}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={classPlan.weeklyHours[subject.id] ?? 0}
                      onChange={(e) => {
                        markDirty();
                        setClasses((prev) =>
                          prev.map((c, i) =>
                            i === classIndex
                              ? {
                                  ...c,
                                  weeklyHours: {
                                    ...c.weeklyHours,
                                    [subject.id]: Number(e.target.value),
                                  },
                                }
                              : c,
                          ),
                        );
                      }}
                      className={cn(INPUT_CLASS, 'w-20')}
                      aria-label={`${subject.name}每周课时`}
                    />
                  </label>
                ))}
            </div>
          </div>
        ))}
        </div>
        <p className="mt-3 text-xs text-gray-600">
          课时数是<strong>参考值</strong>（按官方课时比例区间推算），以本校教学计划为准，可直接改。
        </p>
      </section>

      <section className="rounded-lg border border-season-border bg-season-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">教师任课</h2>
          <button
            type="button"
            onClick={() => {
              markDirty();
              setTeachers((prev) => {
                const maxNum = prev.reduce((max, item) => {
                  const n = Number(item.id.replace(/^t/, ''));
                  return Number.isFinite(n) ? Math.max(max, n) : max;
                }, 0);
                return [...prev, { id: `t${maxNum + 1}`, name: '', subjects: [] }];
              });
            }}
            className={cn(
              'rounded border border-season-border px-3 py-1 text-sm transition hover:border-season-accent',
              FOCUS_RING,
            )}
          >
            添加教师
          </button>
        </div>

        <SpreadsheetImporter
          hint="教师表：一行一位教师，任教学科可用顿号或逗号分隔。导入会替换当前教师。"
          sample="教师姓名 | 任教学科"
          fields={[
            { key: 'name', label: '教师姓名', keywords: ['教师姓名', '教师', '姓名', 'teacher'], required: true },
            { key: 'subjects', label: '任教学科', keywords: ['任教学科', '任教', '科目', 'subjects'] },
          ]}
          onConfirm={(sheet, mapping) => {
            const result = sheetToTeachers(sheet, subjects, {
              name: mapping.name,
              subjects: mapping.subjects,
            });
            if (result.missingColumns.length > 0) {
              setError(
                `未找到${result.missingColumns.map((c) => `「${c}」`).join('、')}列，导入已取消：` +
                  '请检查表头，或在导入预览里把对应字段指到正确的列。',
              );
              return;
            }
            if (result.teachers.length === 0) {
              setError('没有读到有效的教师行（至少要有教师姓名）');
              return;
            }
            markDirty();
            setTeachers(result.teachers);
            setError(
              result.unknownSubjects.length > 0
                ? `已导入 ${result.teachers.length} 位教师；这些科目没认出来，已忽略：${result.unknownSubjects.join('、')}`
                : null,
            );
          }}
        />

        <ul className="mt-4 space-y-2">
          {teachers.map((teacher, index) => (
            <li key={teacher.id} className="flex flex-wrap items-center gap-2">
              <input
                value={teacher.name}
                onChange={(e) => {
                  markDirty();
                  setTeachers((prev) =>
                    prev.map((t, i) => (i === index ? { ...t, name: e.target.value } : t)),
                  );
                }}
                placeholder="教师姓名"
                className={cn(INPUT_CLASS, 'max-w-40')}
                aria-label="教师姓名"
              />
              <div className="flex flex-1 flex-wrap gap-1 text-xs">
                {subjects
                  .filter((s) =>
                    classes.some((c) => c.grade >= s.grades[0] && c.grade <= s.grades[1]),
                  )
                  .map((subject) => {
                  const on = teacher.subjects.includes(subject.id);
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => {
                        markDirty();
                        setTeachers((prev) =>
                          prev.map((t, i) =>
                            i === index
                              ? {
                                  ...t,
                                  subjects: on
                                    ? t.subjects.filter((s) => s !== subject.id)
                                    : [...t.subjects, subject.id],
                                }
                              : t,
                          ),
                        );
                      }}
                      className={cn(
                        'rounded border px-2 py-0.5 transition',
                        on
                          ? 'border-holiday-legal bg-holiday-legal/10 text-holiday-legal'
                          : 'border-season-border text-gray-600',
                        FOCUS_RING,
                      )}
                    >
                      {subject.name}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {error && (
        <p role="alert" className="rounded border border-holiday-legal/40 p-3 text-sm text-holiday-legal">
          {error}
        </p>
      )}

      {result && (
        <section className="space-y-3">
          <div className="rounded-lg border border-season-border bg-season-surface p-4 text-sm text-gray-700">
            教学日 {result.stats.teachingDays} 天 · 共 {result.stats.totalLessons} 节 ·
            已排 {result.stats.scheduledLessons} 节
            {result.stats.unscheduled > 0 && ` · 未排满 ${result.stats.unscheduled} 节`}
            {result.stats.teacherConflicts > 0 &&
              ` · 教师冲突 ${result.stats.teacherConflicts} 处`}
          </div>

          {result.issues.length > 0 && (
            <div className="rounded-lg border border-holiday-legal/40 bg-season-surface p-4">
              <h2 className="mb-2 text-base font-bold">需要处理</h2>
              <ul className="space-y-1 text-sm text-gray-700">
                {result.issues.map((issue, i) => (
                  <li key={`${issue.type}-${i}`}>{issue.message}</li>
                ))}
              </ul>
            </div>
          )}

          {classes.map((classPlan) => (
            <div key={classPlan.id} className="overflow-x-auto rounded-lg border border-season-border bg-season-surface">
              <h2 className="px-4 py-2 text-base font-bold">{classPlan.name} · 第一周课表</h2>
              <table className="w-full min-w-[42rem] text-left text-xs">
                <thead>
                  <tr className="border-y border-season-border">
                    <th scope="col" className="px-2 py-2 font-medium">节次</th>
                    {weekDates.map((date) => (
                      <th key={date} scope="col" className="px-2 py-2 text-center font-medium">
                        {date.slice(5)} 周{'日一二三四五六'[new Date(`${date}T00:00:00Z`).getUTCDay()]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: periodsPerDay }, (_, p) => p + 1).map((period) => (
                    <tr key={period} className="border-b border-season-border last:border-b-0">
                      <th scope="row" className="px-2 py-1.5 font-medium">
                        第{period}节
                      </th>
                      {weekDates.map((date) => {
                        const subject = result.grid[classPlan.id]?.[date]?.[String(period)];
                        return (
                          <td key={date} className="px-2 py-1.5 text-center">
                            {subject ? (
                              <span className="rounded bg-season-bg px-2 py-0.5">
                                {subjectName.get(subject) ?? subject}
                              </span>
                            ) : (
                              <span className="text-gray-600">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
