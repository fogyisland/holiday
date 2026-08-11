/**
 * 1–5 分的运势条。基线配色 `holiday.legal`（=法定节假日红）取自调色板；
 * 已填充段用全饱和、空白段用同色 + 极低透明度，避免硬编码 Tailwind 品牌色字面量。
 */
export function ScoreBar({ label, score }: { label: string; score: number }) {
  const safe = Math.max(1, Math.min(5, Math.round(score)));
  return (
    <div className="flex items-center gap-3" data-score={safe}>
      <span className="w-16 shrink-0 text-sm text-gray-600">{label}</span>
      <div className="flex flex-1 gap-1" role="img" aria-label={`${label} ${safe}/5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={
              i <= safe
                ? 'h-2 flex-1 rounded bg-holiday-legal'
                : 'h-2 flex-1 rounded bg-holiday-legal/10'
            }
            data-segment={i}
          />
        ))}
      </div>
      <span className="w-6 text-right text-sm font-semibold tabular-nums">{safe}</span>
    </div>
  );
}
