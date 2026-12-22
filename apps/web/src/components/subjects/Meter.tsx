export function Meter({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
}) {
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-28 shrink-0 truncate text-gray-700 sm:w-32">{label}</span>
        <span
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-season-bg"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span
            className="block h-full rounded-full bg-holiday-legal/70"
            style={{ width: `${percent}%` }}
          />
        </span>
        <span className="w-10 shrink-0 text-right font-mono text-gray-800">{percent}%</span>
      </div>
      {hint && <p className="mt-0.5 pl-28 text-[10px] text-gray-600 sm:pl-32">{hint}</p>}
    </div>
  );
}
