/**
 * 今天的日期（YYYY-MM-DD），以 Asia/Shanghai 为准。
 * 站点面向中国用户，"今天" 必须是北京时间的今天，与部署机器的时区无关。
 */
export function todayInShanghai(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

/** 在 YYYY-MM-DD 上加减天数，按日历日计算，返回同样格式。 */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return shifted.toISOString().slice(0, 10);
}
