import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 端口在各处的一致性。
 *
 * 真相源是根 package.json 的 `config.port`；API 默认端口、Next 的
 * API_BASE_URL / SITE_URL、启动脚本都从那一个数字派生。
 * 这里逐个核对——漏一处，症状是"站点能开但接口 404"。
 */
describe('端口一致性', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    config?: { port?: number };
  };
  const port = pkg.config?.port;

  it('package.json 定义了端口', () => {
    expect(port).toBeTypeOf('number');
    expect(port).toBeGreaterThan(1024);
  });

  it('next.config.js 从 package.json 取端口，不写死', () => {
    const source = readFileSync(join(root, 'apps', 'web', 'next.config.js'), 'utf8');
    expect(source).toContain("require('../../package.json')");
    expect(source).toContain('config.port');
    // 不该再有写死的端口字面量
    expect(source).not.toMatch(/localhost:\d{4}/);
  });

  it('启动脚本从 package.json 取端口', () => {
    const source = readFileSync(join(root, 'scripts', 'api.sh'), 'utf8');
    expect(source).toContain("package.json').config?.port");
    expect(source).not.toMatch(/PORT="\$\{PORT:-\d+\}"/);
    expect(source).toContain('exec node "$REPO_ROOT/scripts/start.mjs"');
  });

  it('根构建在成功后写入源码指纹', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    expect(manifest.scripts?.postbuild).toBe('node scripts/build-state.mjs write');
  });

  it('API 的默认端口来自共享配置', () => {
    const source = readFileSync(join(root, 'apps', 'api', 'src', 'server.ts'), 'utf8');
    expect(source).toContain('DEFAULT_PORT');
  });

  it('站点侧的 API 基址是运行期推导的，不写死构建期的地址', () => {
    const source = readFileSync(join(root, 'apps', 'web', 'src', 'lib', 'apiBase.ts'), 'utf8');
    // 运行期从 API_BASE_URL / PORT / HOST 推导
    expect(source).toContain('env.API_BASE_URL');
    expect(source).toContain('env.PORT');
    expect(source).toContain('env.HOST');
    // 不能 import 读 package.json 的 @holiday/shared/port：
    // 本文件会被客户端组件间接引入，那会把 node:fs 打进客户端包，构建直接失败。
    expect(source).not.toMatch(/^\s*import[^;]*@holiday\/shared\/port/m);
    // 兜底端口必须与根 package.json 的 config.port 一致
    const fallback = /DEFAULT_API_PORT\s*=\s*(\d+)/.exec(source);
    expect(fallback).not.toBeNull();
    expect(Number(fallback?.[1])).toBe(port);
  });

  it('next.config.js 不再把 API_BASE_URL 内联进构建产物', () => {
    const source = readFileSync(join(root, 'apps', 'web', 'next.config.js'), 'utf8');
    // `env` 段是**构建期**内联，API 基址必须运行期才知道。
    // 只看真正的键赋值（注释里提到它是可以的）。
    expect(source).not.toMatch(/^\s*API_BASE_URL\s*:/m);
  });
});
