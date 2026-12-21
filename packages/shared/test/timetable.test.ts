import { describe, it, expect } from 'vitest';
import {
  generateTimetable,
  subjectsOfStage,
  weeklyTotalForGrade,
  expandTeachingDays,
  ALL_SUBJECTS,
} from '../src/timetable.js';

const PERIODS = Array.from({ length: 8 }, (_, i) => ({
  index: i + 1,
  label: `第${i + 1}节`,
  slot: (i < 4 ? 'morning' : 'afternoon') as 'morning' | 'afternoon',
}));

describe('课程目录', () => {
  it('覆盖小学到高中', () => {
    const ids = ALL_SUBJECTS.map((s) => s.id);
    for (const id of ['chinese', 'math', 'foreign', 'pe', 'art', 'science', 'it']) {
      expect(ids).toContain(id);
    }
    expect(subjectsOfStage('senior').length).toBeGreaterThan(5);
  });

  it('每门课都写明依据出处', () => {
    for (const subject of ALL_SUBJECTS) {
      expect(subject.source.length).toBeGreaterThan(5);
      expect(subject.defaultWeeklyHours).toBeGreaterThanOrEqual(0);
    }
  });

  it('学段每周总课时符合课程方案', () => {
    expect(weeklyTotalForGrade(1)).toBe(26);
    expect(weeklyTotalForGrade(4)).toBe(30);
    expect(weeklyTotalForGrade(8)).toBe(34);
  });

  it('按学段过滤课程：小学不包含初中才开设的物理/化学', () => {
    const primary = subjectsOfStage('primary');
    const junior = subjectsOfStage('junior');
    const primaryIds = primary.map((s) => s.id);
    const juniorIds = junior.map((s) => s.id);
    expect(primaryIds).not.toContain('physics');
    expect(primaryIds).not.toContain('chemistry');
    expect(primaryIds).toContain('chinese');
    expect(juniorIds).toContain('physics');
    expect(juniorIds).toContain('chemistry');
  });
});

describe('expandTeachingDays', () => {
  it('按星期过滤并排除停课日', () => {
    const days = expandTeachingDays(
      '2026-09-01',
      '2026-09-30',
      [1, 2, 3, 4, 5],
      new Set(['2026-09-15']),
    );
    expect(days).not.toContain('2026-09-15');
    expect(days.every((d) => !d.startsWith('2026-09-12'))).toBe(true); // 周六
    expect(days.length).toBeGreaterThan(15);
  });
});

describe('generateTimetable', () => {
  const classes = [
    {
      id: 'c1',
      name: '三(1)班',
      grade: 3,
      weeklyHours: { chinese: 6, math: 4, foreign: 3, pe: 3 },
    },
    {
      id: 'c2',
      name: '三(2)班',
      grade: 3,
      weeklyHours: { chinese: 6, math: 4, foreign: 3, pe: 3 },
    },
  ];
  const teachers = [
    { id: 't1', name: '张老师', subjects: ['chinese'] },
    { id: 't2', name: '李老师', subjects: ['math', 'foreign'] },
    { id: 't3', name: '王老师', subjects: ['pe'] },
  ];

  it('把要求的课时都排上', () => {
    const result = generateTimetable({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1, 2, 3, 4, 5],
      periods: PERIODS,
      classes,
      teachers,
    });
    expect(result.stats.unscheduled).toBe(0);
    expect(result.stats.scheduledLessons).toBe(result.stats.totalLessons);
    expect(result.issues.filter((i) => i.type === 'unscheduled')).toHaveLength(0);
  });

  it('每个班每节都只有一门课', () => {
    const result = generateTimetable({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1, 2, 3, 4, 5],
      periods: PERIODS,
      classes,
      teachers,
    });
    for (const classGrid of Object.values(result.grid)) {
      for (const dayMap of Object.values(classGrid)) {
        const subjects = Object.values(dayMap);
        expect(new Set(subjects).size).toBe(subjects.length);
      }
    }
  });

  it('每天的课时不超过上限', () => {
    const result = generateTimetable({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1, 2, 3, 4, 5],
      periods: PERIODS,
      classes,
      teachers,
      maxPeriodsPerDay: 6,
    });
    for (const classGrid of Object.values(result.grid)) {
      for (const dayMap of Object.values(classGrid)) {
        expect(Object.keys(dayMap).length).toBeLessThanOrEqual(6);
      }
    }
  });

  it('停课日不排课', () => {
    const result = generateTimetable({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1, 2, 3, 4, 5],
      periods: PERIODS,
      classes,
      teachers,
      noClassDates: ['2026-09-01', '2026-09-02'],
    });
    for (const classGrid of Object.values(result.grid)) {
      expect(classGrid['2026-09-01']).toBeUndefined();
      expect(classGrid['2026-09-02']).toBeUndefined();
    }
  });

  it('教师不在同一时段上两个班的课', () => {
    const result = generateTimetable({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1, 2, 3, 4, 5],
      periods: PERIODS,
      classes,
      teachers,
    });
    // 张老师只教语文，两个班不能同时上语文
    const teacherBusy = new Map<string, string>();
    let conflicts = 0;
    for (const [classId, classGrid] of Object.entries(result.grid)) {
      for (const [date, dayMap] of Object.entries(classGrid)) {
        for (const [period, subject] of Object.entries(dayMap)) {
          const teacherId = subject === 'chinese' ? 't1' : subject === 'pe' ? 't3' : 't2';
          const key = `${teacherId}#${date}#${period}`;
          if (teacherBusy.has(key)) conflicts += 1;
          teacherBusy.set(key, classId);
        }
      }
    }
    expect(conflicts).toBe(0);
  });

  it('同样输入必得同样结果（可复现）', () => {
    const input = {
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1, 2, 3, 4, 5],
      periods: PERIODS,
      classes,
      teachers,
    };
    expect(generateTimetable(input).grid).toEqual(generateTimetable(input).grid);
  });

  it('课时不足时如实报告未排满', () => {
    const result = generateTimetable({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      weekdays: [1],
      periods: PERIODS.slice(0, 2),
      classes: [
        { id: 'c1', name: '一班', grade: 3, weeklyHours: { chinese: 6, math: 6 } },
      ],
      teachers,
    });
    expect(result.stats.unscheduled).toBeGreaterThan(0);
    expect(result.issues.some((i) => i.type === 'unscheduled')).toBe(true);
  });
});
