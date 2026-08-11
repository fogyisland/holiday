/**
 * Years the holidays pages are prerendered for. Centralised so the index page
 * links and `generateStaticParams` cannot drift apart.
 */
export const STATIC_YEARS: readonly number[] = [2026, 2027];

/**
 * Years accepted by the `/holidays/[year]` route. Wider than STATIC_YEARS:
 * anything in range renders on demand, and a year the API has no data for
 * falls through to notFound() rather than being rejected up front.
 */
export const MIN_YEAR = 1950;
export const MAX_YEAR = 2100;

export function isSupportedYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}
