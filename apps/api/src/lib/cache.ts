import { computeEtag } from './etag.js';

type CacheEntry = { value: unknown; etag: string; expiresAt: number };

const cache = new Map<string, CacheEntry>();

export function memo<T>(key: string, ttlSeconds: number, factory: () => T): T {
  const now = Date.now();
  const entry = cache.get(key);
  if (entry && entry.expiresAt > now) {
    return entry.value as T;
  }
  const value = factory();
  const etag = computeEtag(value);
  cache.set(key, { value, etag, expiresAt: now + ttlSeconds * 1000 });
  return value;
}

export function invalidateCache(): void {
  cache.clear();
}