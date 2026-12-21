import { describe, it, expect } from 'vitest';
import {
  detectColumns,
  parseDates,
  parseWeekdays,
  sheetToStaff,
  columnLetter,
  type StaffColumn,
} from '../src/lib/staffImport';
import {
  matchSubject,
  sheetToClasses,
  sheetToTeachers,
} from '../src/lib/timetableImport';
import { ALL_SUBJECTS } from '@holiday/shared/timetable';

describe('parseWeekdays', () => {
  it('认中文星期', () => {
    expect(parseWeekdays('日')).toEqual([0]);
    expect(parseWeekdays('一,三,五')).toEqual([1, 3, 5]);
    expect(parseWeekdays('周一 周三')).toEqual([1, 3]);
  });

  it('认数字与"周末"', () => {
    expect(parseWeekdays('0,6')).toEqual([0, 6]);
    expect(parseWeekdays('周末')).toEqual([0, 6]);
  });

  it('空值返回空数组', () => {
    expect(parseWeekdays('')).toEqual([]);
  });
});

describe('parseDates', () => {
  it('规范化多种日期写法', () => {
    expect(parseDates('2026-10-01,2026/10/2、2026.10.3')).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
    ]);
  });

  it('忽略不是日期的东西', () => {
    expect(parseDates('2026-10-01,随便写的')).toEqual(['2026-10-01']);
  });
});

describe('detectColumns', () => {
  it('按表头关键词识别列', () => {
    const mapping = detectColumns(['姓名', '岗位', '每周休息', '最多连上', '不可上班日期']);
    expect(mapping.name).toBe(0);
    expect(mapping.role).toBe(1);
    expect(mapping.restDays).toBe(2);
    expect(mapping.maxConsecutive).toBe(3);
    expect(mapping.unavailableDates).toBe(4);
  });

  it('识别英文表头', () => {
    const mapping = detectColumns(['name', 'role', 'rest days', 'consecutive', 'unavailable']);
    expect(mapping.name).toBe(0);
    expect(mapping.unavailableDates).toBe(4);
  });

  it('没有表头时退回位置约定', () => {
    const mapping = detectColumns(['a', 'b', 'c', 'd', 'e']);
    expect(mapping.name).toBe(0);
    expect(mapping.maxConsecutive).toBe(3);
  });
});

describe('sheetToStaff', () => {
  it('把表格变成人员名单', () => {
    const sheet = [
      ['姓名', '岗位', '每周休息', '最多连上', '不可上班日期'],
      ['张敏', '店长', '日', '6', '2026-10-01'],
      ['李强', '店员', '一,三', '5', ''],
    ];
    const mapping = detectColumns(sheet[0]!);
    const staff = sheetToStaff(sheet, mapping as Record<StaffColumn, number>);

    expect(staff).toHaveLength(2);
    expect(staff[0]).toMatchObject({
      name: '张敏',
      role: '店长',
      weeklyRestDays: [0],
      maxConsecutiveDays: 6,
      unavailableDates: ['2026-10-01'],
    });
    expect(staff[1]).toMatchObject({ name: '李强', weeklyRestDays: [1, 3] });
  });

  it('跳过没有姓名的行', () => {
    const sheet = [
      ['姓名', '岗位'],
      ['', '店员'],
      ['王芳', '店员'],
    ];
    const mapping = detectColumns(sheet[0]!);
    expect(sheetToStaff(sheet, mapping as Record<StaffColumn, number>)).toHaveLength(1);
  });
});

describe('columnLetter', () => {
  it('A、B、…、AA', () => {
    expect(columnLetter(0)).toBe('A');
    expect(columnLetter(1)).toBe('B');
    expect(columnLetter(25)).toBe('Z');
    expect(columnLetter(26)).toBe('AA');
  });
});

describe('排课导入', () => {
  it('科目表头按别名匹配课程目录', () => {
    expect(matchSubject('语文', ALL_SUBJECTS)).toBe('chinese');
    expect(matchSubject('外语（英语）', ALL_SUBJECTS)).toBe('foreign');
    expect(matchSubject('体育与健康', ALL_SUBJECTS)).toBe('pe');
    expect(matchSubject('音乐', ALL_SUBJECTS)).toBe('art');
    expect(matchSubject('看不懂的列', ALL_SUBJECTS)).toBeNull();
  });

  it('班级宽表 → 班级与课时', () => {
    const sheet = [
      ['班级名称', '年级', '语文', '数学', '英语'],
      ['三(1)班', '3', '6', '4', '3'],
      ['三(2)班', '3', '5', '4', '3'],
    ];
    const result = sheetToClasses(sheet, ALL_SUBJECTS);
    expect(result.classes).toHaveLength(2);
    expect(result.classes[0]).toMatchObject({
      name: '三(1)班',
      grade: 3,
      weeklyHours: { chinese: 6, math: 4, foreign: 3 },
    });
    expect(result.unknownSubjects).toEqual([]);
  });

  it('认不出的表头会列出来，不静默吞掉', () => {
    const sheet = [
      ['班级名称', '语文', '自创科目'],
      ['一班', '6', '2'],
    ];
    const result = sheetToClasses(sheet, ALL_SUBJECTS);
    expect(result.unknownSubjects).toEqual(['自创科目']);
    expect(result.classes[0]?.weeklyHours).toEqual({ chinese: 6 });
  });

  it('教师表 → 教师与任教学科', () => {
    const sheet = [
      ['教师姓名', '任教学科'],
      ['张老师', '语文'],
      ['李老师', '数学、英语'],
    ];
    const result = sheetToTeachers(sheet, ALL_SUBJECTS);
    expect(result.teachers).toHaveLength(2);
    expect(result.teachers[1]?.subjects).toEqual(['math', 'foreign']);
  });

  it('教师表里认不出的科目会列出来', () => {
    const sheet = [
      ['教师姓名', '任教学科'],
      ['张老师', '语文、跳绳'],
    ];
    const result = sheetToTeachers(sheet, ALL_SUBJECTS);
    expect(result.unknownSubjects).toEqual(['跳绳']);
    expect(result.teachers[0]?.subjects).toEqual(['chinese']);
  });
});
