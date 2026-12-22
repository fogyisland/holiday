'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/lib/a11y';
import { SectionCard, StepHeader } from './SectionCard';
import type { MajorGroupOption } from './types';
import { MAX_TARGET_GROUPS } from './utils';

const INPUT_CLASS = cn(
  'w-full rounded-md border border-season-border bg-season-surface px-3 py-2 pl-9 text-sm text-season-text',
  FOCUS_RING,
);

export function MajorGoalPanel({
  majorGroups,
  targets,
  onToggleTarget,
  onClearTargets,
}: {
  majorGroups: readonly MajorGroupOption[];
  targets: string[];
  onToggleTarget: (id: string) => void;
  onClearTargets: () => void;
}) {
  const [query, setQuery] = useState('');
  const [discipline, setDiscipline] = useState('全部');
  const [expanded, setExpanded] = useState(false);

  const disciplines = useMemo(() => {
    const seen: string[] = [];
    for (const group of majorGroups) {
      if (group.discipline && !seen.includes(group.discipline)) seen.push(group.discipline);
    }
    return seen;
  }, [majorGroups]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return majorGroups.filter((group) => {
      if (discipline !== '全部' && group.discipline !== discipline) return false;
      if (!keyword) return true;
      return (
        group.name.toLowerCase().includes(keyword) ||
        group.discipline.toLowerCase().includes(keyword) ||
        (group.careers ?? '').toLowerCase().includes(keyword)
      );
    });
  }, [discipline, majorGroups, query]);

  const showAll = expanded || query.trim().length > 0 || discipline !== '全部';
  const visible = showAll ? filtered : filtered.slice(0, 12);
  const nameById = useMemo(
    () => new Map(majorGroups.map((group) => [group.id, group] as const)),
    [majorGroups],
  );

  return (
    <SectionCard>
      <StepHeader
        step="Step 02"
        title="目标专业（可选）"
        description={
          <>
            选了目标专业后，排序会改成以<strong>目标专业覆盖率</strong>为主——「我能不能报想学的专业」比「能报多少专业」更重要。
          </>
        }
        aside={
          targets.length > 0 ? (
            <button
              type="button"
              onClick={onClearTargets}
              className={cn(
                'rounded-md border border-season-border px-2.5 py-1 text-xs text-gray-600 transition hover:border-holiday-legal hover:text-holiday-legal',
                FOCUS_RING,
              )}
            >
              清除已选（{targets.length}/{MAX_TARGET_GROUPS}）
            </button>
          ) : (
            <span className="rounded-full border border-season-border bg-season-bg/60 px-2.5 py-1 text-[11px] text-gray-600">
              最多选 {MAX_TARGET_GROUPS} 个
            </span>
          )
        }
      />

      {targets.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5 rounded-lg border border-holiday-legal/20 bg-holiday-legal/5 p-2.5">
          {targets.map((id) => {
            const group = nameById.get(id);
            return (
              <button
                key={id}
                type="button"
                title={group?.careers ? `就业方向：${group.careers}` : group?.name}
                onClick={() => onToggleTarget(id)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border border-holiday-legal/40 bg-season-surface px-2.5 py-1 text-[11px] font-medium text-holiday-legal transition hover:border-holiday-legal',
                  FOCUS_RING,
                )}
              >
                {group?.name ?? id}
                <span aria-hidden="true">×</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="relative">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setExpanded(false);
          }}
          placeholder="搜索专业大类或就业方向，如：计算机、医学、金融"
          aria-label="搜索目标专业"
          className={INPUT_CLASS}
        />
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="按学科门类筛选">
        {['全部', ...disciplines].map((item) => {
          const active = discipline === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setDiscipline(item);
                setExpanded(false);
              }}
              className={cn(
                'rounded-md border px-2.5 py-1 text-[11px] transition',
                active
                  ? 'border-season-accent bg-season-accent/10 font-semibold text-season-accent'
                  : 'border-season-border bg-season-surface text-gray-600 hover:border-season-accent',
                FOCUS_RING,
              )}
            >
              {item}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {visible.map((group) => {
          const selected = targets.includes(group.id);
          const reachedLimit = targets.length >= MAX_TARGET_GROUPS && !selected;
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={selected}
              disabled={reachedLimit}
              title={
                group.careers
                  ? `${group.discipline} · 就业方向：${group.careers}`
                  : group.discipline
              }
              onClick={() => onToggleTarget(group.id)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs transition',
                selected
                  ? 'border-holiday-legal bg-holiday-legal text-white shadow-sm'
                  : 'border-season-border bg-season-surface text-gray-700 hover:border-season-accent hover:text-season-text',
                reachedLimit && 'cursor-not-allowed opacity-45 hover:border-season-border',
                FOCUS_RING,
              )}
            >
              {group.name}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="mt-3 text-xs text-gray-600">
          没有匹配的专业大类，试试「计算机」「医学」「金融」或切换学科门类。
        </p>
      )}
      {!showAll && filtered.length > 12 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={cn('mt-3 rounded text-xs font-medium text-season-accent hover:underline', FOCUS_RING)}
        >
          展开全部 {filtered.length} 个专业类
        </button>
      )}
      {showAll && filtered.length > 12 && query.trim().length === 0 && discipline === '全部' && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className={cn('mt-3 rounded text-xs font-medium text-season-accent hover:underline', FOCUS_RING)}
        >
          收起专业列表
        </button>
      )}
    </SectionCard>
  );
}
