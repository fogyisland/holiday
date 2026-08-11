import Link from 'next/link';
import { STATIC_YEARS } from '@/lib/years';

export default function HolidaysIndex() {
  return (
    <div className="mx-auto max-w-6xl p-4">
      <h1 className="mb-6 text-3xl font-bold">节假日</h1>
      <div className="grid gap-4 md:grid-cols-3">
        {STATIC_YEARS.map((y) => (
          <Link
            key={y}
            href={`/holidays/${y}`}
            className="rounded border p-6 hover:bg-gray-50"
          >
            <p className="text-2xl font-bold">{y}</p>
            <p className="text-sm text-gray-500">年历视图</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
