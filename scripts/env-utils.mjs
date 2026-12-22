import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 从仓库根目录 `.env` 读取指定配置项。
 * 只读取单个键，不整体注入 process.env，避免影响测试环境变量。
 */
export function readEnvValue(root, name) {
  try {
    const content = readFileSync(join(root, '.env'), 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
      if (key !== name) continue;
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      return value;
    }
  } catch {
    // .env 不存在或不可读时返回 null，由调用方回退默认值
  }
  return null;
}
