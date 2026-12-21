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
  });

  it('API 的默认端口来自共享配置', () => {
    const source = readFileSync(join(root, 'apps', 'api', 'src', 'server.ts'), 'utf8');
    expect(source).toContain('DEFAULT_PORT');
  });
});
