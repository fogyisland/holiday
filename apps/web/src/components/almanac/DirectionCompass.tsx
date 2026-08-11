/**
 * 财神 / 喜神 / 福神 方位。三列并排展示。
 * 每个方向都可能为 null（API 返回缺失时），缺则渲染一个占位短横，避免出现 "null" 字样。
 */
export function DirectionCompass({
  caiShen,
  xiShen,
  fuShen,
}: {
  caiShen: string | null;
  xiShen: string | null;
  fuShen: string | null;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      <div>
        <p className="text-xs text-gray-500">财神</p>
        <p className="text-lg font-semibold">{caiShen ?? '—'}</p>
      </div>
      <div>
        <p className="text-xs text-gray-500">喜神</p>
        <p className="text-lg font-semibold">{xiShen ?? '—'}</p>
      </div>
      <div>
        <p className="text-xs text-gray-500">福神</p>
        <p className="text-lg font-semibold">{fuShen ?? '—'}</p>
      </div>
    </div>
  );
}
