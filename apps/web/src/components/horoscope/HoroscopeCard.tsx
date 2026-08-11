import { Card } from '@/components/ui/Card';
import type { HoroscopeResponseItem } from '@/lib/api';
import { ScoreBar } from './ScoreBar';

/**
 * 卡片把 API 来的 `scores`/`text` 嵌套结构解平为五个带中文标签的条。
 *
 * 防御点：
 *  - luckyColor / luckyNumber 是 `string | null` / `number | null`，裸渲染会得到
 *    "幸运色：null"——只在非空时渲染文本节点。
 *  - text 里五个段落都可能是 null；空字符串也跳过（约定"无内容"）。
 *  - score 用 `Math.max(1, Math.min(5, Math.round(x)))` 收口，渲染层对脏数据不挂。
 */
type Label = '综合' | '爱情' | '事业' | '财运' | '健康';
type TextLabel = Label;

const SCORE_ROWS: ReadonlyArray<{ key: keyof HoroscopeResponseItem['scores']; label: Label }> = [
  { key: 'overall', label: '综合' },
  { key: 'love', label: '爱情' },
  { key: 'career', label: '事业' },
  { key: 'wealth', label: '财运' },
  { key: 'health', label: '健康' },
];

const TEXT_ROWS: ReadonlyArray<{ key: keyof HoroscopeResponseItem['text']; label: TextLabel }> = [
  { key: 'overall', label: '综合' },
  { key: 'love', label: '爱情' },
  { key: 'career', label: '事业' },
  { key: 'wealth', label: '财运' },
  { key: 'health', label: '健康' },
];

export function HoroscopeCard({ data }: { data: HoroscopeResponseItem }) {
  const hasLucky = data.luckyColor !== null || data.luckyNumber !== null;

  return (
    <Card>
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-2xl font-bold">{data.nameZh}</h2>
        <span className="text-xs text-gray-500">{data.element}</span>
      </div>
      <div className="space-y-2">
        {SCORE_ROWS.map(({ key, label }) => (
          <ScoreBar key={key} label={label} score={data.scores[key]} />
        ))}
      </div>
      <div className="mt-6 space-y-3 text-sm">
        {TEXT_ROWS.map(({ key, label }) => {
          const value = data.text[key];
          if (value === null || value === '') return null;
          return (
            <p key={key}>
              <span className="text-gray-500">{label}：</span>
              {value}
            </p>
          );
        })}
      </div>
      {hasLucky && (
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t pt-4 text-sm">
          {data.luckyColor !== null && (
            <span>
              <span className="text-gray-500">幸运色：</span>
              {data.luckyColor}
            </span>
          )}
          {data.luckyNumber !== null && (
            <span>
              <span className="text-gray-500">幸运数字：</span>
              {data.luckyNumber}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
