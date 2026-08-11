import { createHash } from 'node:crypto';

export function computeEtag(payload: unknown): string {
  const json = JSON.stringify(payload);
  const hash = createHash('sha256').update(json).digest('base64').slice(0, 22);
  return `"${hash}"`;
}