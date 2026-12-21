import { createHash } from 'node:crypto';

/**
 * 计算 ETag 时忽略易变字段 `meta.generatedAt`。
 *
 * 之前直接把整个响应（含 generatedAt）哈希进去，导致每次请求的 ETag 都不同，
 * `If-None-Match` 永远命中不了 304，条件请求形同虚设。这里在哈希前剥掉
 * generatedAt，让 ETag 只由实际数据决定。
 */
function normalizeForEtag(payload: unknown): unknown {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    const meta = record.meta;
    if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
      const { generatedAt: _ignored, ...rest } = meta as Record<string, unknown>;
      void _ignored;
      return { ...record, meta: rest };
    }
  }
  return payload;
}

export function computeEtag(payload: unknown): string {
  const json = JSON.stringify(normalizeForEtag(payload));
  const hash = createHash('sha256').update(json).digest('base64').slice(0, 22);
  return `"${hash}"`;
}

/** 判断请求头 If-None-Match 是否命中当前 ETag（兼容弱校验前缀与逗号列表）。 */
export function isEtagMatch(
  header: string | string[] | undefined,
  etag: string,
): boolean {
  if (!header) return false;
  const raw = Array.isArray(header) ? header.join(',') : header;
  const stripWeak = (value: string): string => value.replace(/^W\//i, '');
  const expected = stripWeak(etag.trim());
  return raw.split(',').some((part) => {
    const candidate = part.trim();
    if (!candidate) return false;
    if (candidate === '*') return true;
    return stripWeak(candidate) === expected;
  });
}
