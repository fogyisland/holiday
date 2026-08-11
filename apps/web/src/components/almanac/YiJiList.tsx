/**
 * 宜 / 忌 列表。两列并排：左侧为今日宜做之事，右侧为今日忌做之事。
 * 颜色来自 `holiday.yi` / `holiday.ji` 这两个语义化色板——不要硬编码颜色字面量。
 */
export function YiJiList({ yi, ji }: { yi: string[]; ji: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <p className="text-xs font-medium text-holiday-yi">宜</p>
        {yi.length > 0 ? (
          <ul className="mt-2 space-y-1">
            {yi.map((y) => (
              <li key={y} className="text-sm">{y}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gray-400">—</p>
        )}
      </div>
      <div>
        <p className="text-xs font-medium text-holiday-ji">忌</p>
        {ji.length > 0 ? (
          <ul className="mt-2 space-y-1">
            {ji.map((j) => (
              <li key={j} className="text-sm">{j}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gray-400">—</p>
        )}
      </div>
    </div>
  );
}
