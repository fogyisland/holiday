'use client';

import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { readSpreadsheet, type Sheet } from '@/lib/spreadsheet';
import { columnLetter } from '@/lib/staffImport';

/**
 * 通用的表格导入器：选文件 → 预览 → 选列 → 确认。
 *
 * 排班的「人员名单」与排课的「班级/教师」都用它，只是字段不同。
 * 解析本身交给调用方（`onConfirm` 拿到原始表格与列映射后自己处理），
 * 这样两个场景不用共用一套解析逻辑。
 */

/** 一个待映射的字段。 */
export interface ImportField {
  key: string;
  label: string;
  /** 表头里出现这些词就自动选中该列。 */
  keywords: string[];
  required?: boolean;
}

function computeAutoMapping(
  header: string[],
  fields: ImportField[],
): Record<string, number> {
  const result: Record<string, number> = {};
  const used = new Set<number>();
  header.forEach((cell, index) => {
    const text = cell.trim().toLowerCase();
    if (!text) return;
    for (const field of fields) {
      if (used.has(index)) continue;
      if (result[field.key] !== undefined) continue;
      const hit = field.keywords.some((keyword) => text.includes(keyword.toLowerCase()));
      if (hit) {
        result[field.key] = index;
        used.add(index);
        return;
      }
    }
  });
  // 没识别出来的字段给个空位（-1 = 不导入）
  for (const field of fields) {
    if (result[field.key] === undefined) result[field.key] = -1;
  }
  return result;
}

export function SpreadsheetImporter({
  fields,
  onConfirm,
  hint,
  sample,
}: {
  fields: ImportField[];
  onConfirm: (sheet: Sheet, mapping: Record<string, number>) => void;
  hint?: string;
  /** 模板说明（第一行示例表头）。 */
  sample?: string;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [fileName, setFileName] = useState('');
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 必须 memo：直接写 `sheet?.[0] ?? []` 每次渲染都是新数组。
  const header = useMemo(() => sheet?.[0] ?? [], [sheet]);

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setBusy(true);
      setError(null);
      try {
        const parsed = await readSpreadsheet(file);
        if (parsed.length === 0) {
          setError('这个文件里没读到数据');
          setSheet(null);
          return;
        }
        setSheet(parsed);
        setFileName(file.name);
        setMapping(computeAutoMapping(parsed[0] ?? [], fields));
      } catch (err) {
        setError(err instanceof Error ? err.message : '读取文件失败');
        setSheet(null);
      } finally {
        setBusy(false);
      }
    },
    [fields],
  );

  return (
    <div className="rounded-lg border border-season-border bg-season-surface p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">从 Excel / CSV 导入</h3>
          {hint && <p className="mt-1 text-xs text-gray-600">{hint}</p>}
          {sample && (
            <p className="mt-1 text-xs text-gray-600">
              表头示例：<code className="font-mono">{sample}</code>
            </p>
          )}
        </div>
        <label className="inline-block">
          <span className="sr-only">选择文件</span>
          <input
            type="file"
            accept=".xlsx,.xlsm,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => void onFile(e.target.files?.[0])}
            className={cn('text-sm', FOCUS_RING)}
          />
        </label>
      </div>

      {busy && <p className="mt-2 text-xs text-gray-600">读取中…</p>}
      {error && (
        <p role="alert" className="mt-2 rounded border border-holiday-legal/40 p-2 text-xs text-holiday-legal">
          {error}
        </p>
      )}

      {sheet && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-gray-600">
            已读取 <strong>{fileName}</strong>，共 {sheet.length} 行（含表头）。
          </p>

          {/* 预览 */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-xs">
              <thead>
                <tr className="border-b border-season-border">
                  {header.map((cell, index) => (
                    <th key={index} scope="col" className="px-2 py-1.5 font-medium">
                      <span className="font-mono text-gray-600">{columnLetter(index)}</span>{' '}
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.slice(1, 6).map((row, rowIndex) => (
                  <tr key={rowIndex} className="border-b border-season-border last:border-b-0">
                    {header.map((_, colIndex) => (
                      <td key={colIndex} className="px-2 py-1.5">
                        {(row[colIndex] ?? '').slice(0, 18)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 列映射 */}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((field) => (
              <label key={field.key} className="block text-xs">
                <span className="mb-1 block font-medium">
                  {field.label}
                  {field.required && <span className="text-holiday-legal"> *</span>}
                </span>
                <select
                  value={mapping[field.key] ?? -1}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                  }
                  className={cn(
                    'w-full rounded border border-season-border bg-season-surface px-2 py-1.5 text-sm',
                    FOCUS_RING,
                  )}
                >
                  <option value={-1}>不导入</option>
                  {header.map((cell, index) => (
                    <option key={index} value={index}>
                      {columnLetter(index)} · {cell || '(空)'}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onConfirm(sheet, mapping)}
            className={cn(
              'rounded bg-holiday-legal px-4 py-2 text-sm font-semibold text-white transition hover:brightness-90',
              FOCUS_RING,
            )}
          >
            导入
          </button>
        </div>
      )}
    </div>
  );
}
