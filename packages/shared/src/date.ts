export function dateRange(start: string, end: string): string[] {
  const result: string[] = [];
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  if (endDate < startDate) return [];
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    const iso = cursor.toISOString().slice(0, 10);
    result.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export function isWeekend(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}
