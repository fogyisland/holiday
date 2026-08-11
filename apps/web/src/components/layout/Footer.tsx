import { COPYRIGHT_LINE, DATA_SOURCE_LINE, DISCLAIMER_PARAGRAPHS } from '@/lib/legal';
import { todayInShanghai } from '@/lib/date';

export function Footer() {
  const year = Number(todayInShanghai().slice(0, 4));
  return (
    <footer className="border-t border-season-border bg-season-surface">
      <div className="mx-auto max-w-6xl p-6 text-sm text-gray-600">
        <p>{DISCLAIMER_PARAGRAPHS[0]}</p>
        <p>{DISCLAIMER_PARAGRAPHS[1]}</p>
        <p className="mt-2">{`${COPYRIGHT_LINE(year)} · ${DATA_SOURCE_LINE}`}</p>
      </div>
    </footer>
  );
}