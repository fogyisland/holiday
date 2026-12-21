import { computeEtag } from './etag.js';

type CacheEntry = { value: unknown; etag: string; expiresAt: number };

/** 缓存条目上限，防止多年份/多参数查询把内存无限撑大。 */
const MAX_CACHE_ENTRIES = 500;

/**
 * 内存缓存（异步工厂）。
 *
 * 键由**作用域 + 键**拼成（`scope::key`）。作用域通常是数据库路径或连接标识——
 * 同一个进程里如果开了多个实例（自测、测试用例），它们的数据库内容不同，
 * 共用一份缓存会让后一个实例读到前一个实例的旧数据。
 */
const cache = new Map<string, CacheEntry>();
/** 同一键的并发请求共享同一个加载 Promise，避免缓存击穿。 */
const inflight = new Map<string, Promise<unknown>>();

export async function memo<T>(
  scope: string,
  key: string,
  ttlSeconds: number,
  factory: () => T | Promise<T>,
): Promise<T> {
  const cacheKey = `${scope}::${key}`;
  const now = Date.now();
  const entry = cache.get(cacheKey);
  if (entry && entry.expiresAt > now) {
    return entry.value as T;
  }
  const pending = inflight.get(cacheKey);
  if (pending) return pending as Promise<T>;
  const promise = Promise.resolve()
    .then(factory)
    .then((value) => {
      const etag = computeEtag(value);
      cache.set(cacheKey, { value, etag, expiresAt: Date.now() + ttlSeconds * 1000 });
      if (cache.size > MAX_CACHE_ENTRIES) {
        const current = Date.now();
        for (const [k, v] of cache) {
          if (v.expiresAt <= current) cache.delete(k);
        }
        while (cache.size > MAX_CACHE_ENTRIES) {
          const oldest = cache.keys().next().value;
          if (oldest === undefined) break;
          cache.delete(oldest);
        }
      }
      return value;
    })
    .finally(() => {
      inflight.delete(cacheKey);
    });
  inflight.set(cacheKey, promise);
  return promise;
}

/**
 * 失效某个作用域（通常是 dbPath / store 标识）的全部缓存项。
 */
export function invalidateScope(scope: string): void {
  const prefix = `${scope}::`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
  for (const key of inflight.keys()) {
    if (key.startsWith(prefix)) inflight.delete(key);
  }
}

export function invalidateCache(): void {
  cache.clear();
  inflight.clear();
}
