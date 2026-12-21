import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 端口的**唯一真相源**：仓库根 `package.json` 的 `config.port`。
 *
 * 为什么要绕这一圈：端口散落在七八个地方（API 默认值、Next 的 API_BASE_URL、
 * 启动脚本、文档、OpenAPI 里的 server URL……），改一次漏一处，
 * 症状是"站点能开但接口 404"或者"文档写的地址打不开"。
 * 现在它们都从这里读，改端口只改 package.json 一处。
 *
 * 兜底值只在根 package.json 读不到时生效（正常不会发生）。
 */
const FALLBACK_PORT = 3856;

function readPortFromRootPackageJson(): number {
  try {
    // 本文件编译后在 packages/shared/dist/port.js，源码在 packages/shared/src/port.ts；
    // 两种情况下仓库根都在三层之上。
    const here = dirname(fileURLToPath(import.meta.url));
    const root = join(here, '..', '..', '..');
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      config?: { port?: unknown };
    };
    const port = pkg.config?.port;
    if (typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65536) {
      return port;
    }
  } catch {
    // 读不到就用兜底值，不让服务因为一个配置文件起不来。
  }
  return FALLBACK_PORT;
}

/** 全站默认端口。 */
export const DEFAULT_PORT = readPortFromRootPackageJson();

/** 站点对外地址（本地开发用）。 */
export const LOCAL_ORIGIN = `http://localhost:${DEFAULT_PORT}`;
