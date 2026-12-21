import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildServer } from '../src/server.js';

/**
 * OpenAPI 文档与真实路由的一致性。
 *
 * ## 为什么要有这个测试
 *
 * 过去这份文档只覆盖了「数据类」端点，而且**写了不存在的端点**
 * （`/holidays/meta/{id}` —— 调用只会得到 404）。接入方按文档生成客户端时，
 * 登录、注册、申请 Token 这些必需的一步全都缺失，只能去翻源码。
 *
 * 这个测试把两份清单对齐：
 * - 代码里注册了哪些 `/api/v1/*` 路由（从路由源文件里扫出来）；
 * - OpenAPI 文档里声明了哪些路径。
 *
 * 两条规则：
 * 1. **文档里不能有代码里没有的路径**（写了就是骗人）；
 * 2. **代码里有、文档里没有的路径必须被显式列入「暂不公开」清单**，
 *    并写明理由 —— 不允许悄悄漏掉。
 */
const API_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'routes');

/**
 * 显式豁免清单：这些端点不进 OpenAPI。
 * 写在这里是为了「必须有人决定过」，而不是「忘了写」。
 */
const NOT_DOCUMENTED: Record<string, string> = {
  '/api/v1/openapi.json': '这份文档本身就是 OpenAPI 描述，不自我描述',
};

/**
 * 从路由源文件里扫出注册过的 `/api/v1/*` 路径。
 *
 * Fastify 的路径参数写作 `:id`，OpenAPI 写作 `{id}` —— 这里统一成后者，
 * 两边才能对上。
 */
function collectDeclaredRoutes(): Set<string> {
  const routes = new Set<string>();
  for (const name of readdirSync(API_DIR)) {
    if (!name.endsWith('.ts')) continue;
    const src = readFileSync(join(API_DIR, name), 'utf8');
    const re = /app\.(get|post|put|patch|delete)\(\s*'(\/api\/v1\/[^']*)'/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(src)) !== null) {
      routes.add(match[2]!.replace(/:([A-Za-z0-9_]+)/g, '{$1}'));
    }
  }
  return routes;
}

/** 建一个临时实例并取回 OpenAPI 文档。 */
async function fetchOpenApiDocument(): Promise<{ paths: Record<string, unknown> }> {
  const dir = mkdtempSync(join(tmpdir(), 'openapi-'));
  const app = await buildServer(join(dir, 'test.db'), {
    apiKeys: [{ key: 'k' }],
    useSqlite: true,
  });
  try {
    const res = await app.inject({ method: 'GET', url: '/api/v1/openapi.json' });
    return res.json() as { paths: Record<string, unknown> };
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('OpenAPI 文档与真实路由一致', () => {
  it('文档里没有「代码里不存在」的端点', async () => {
    const doc = await fetchOpenApiDocument();

    const declared = collectDeclaredRoutes();
    const documented = Object.keys(doc.paths).map((p) => `/api/v1${p}`);
    const missing = documented.filter((p) => !declared.has(p));
    expect(missing, 'OpenAPI 写了不存在的端点').toEqual([]);
  });

  it('真实路由都被文档覆盖（或显式豁免）', async () => {
    const doc = await fetchOpenApiDocument();

    const declared = collectDeclaredRoutes();
    const documented = new Set(Object.keys(doc.paths).map((p) => `/api/v1${p}`));
    const missing = [...declared].filter(
      (p) => !documented.has(p) && !(p in NOT_DOCUMENTED),
    );
    expect(missing, '这些端点既没进文档，也没写进豁免清单').toEqual([]);
  });

  it('豁免清单里的路径都真的存在（防止清单腐化）', () => {
    const declared = collectDeclaredRoutes();
    for (const path of Object.keys(NOT_DOCUMENTED)) {
      expect(declared.has(path), `豁免清单里的 ${path} 已经不存在了`).toBe(true);
    }
  });
});
