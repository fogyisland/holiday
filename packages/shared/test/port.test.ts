import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PORT, LOCAL_ORIGIN } from '../src/port.js';

/**
 * 端口的一致性守卫。
 *
 * 端口散落在七八个地方时，改一处漏一处的症状很隐蔽：
 * 「站点能开但接口 404」「文档写的地址打不开」。
 * 现在真相源是根 package.json 的 `config.port`，这里钉住它。
 */
describe('端口配置', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    config?: { port?: number };
  };

  it('根 package.json 里的 config.port 是端口真相源', () => {
    expect(pkg.config?.port).toBeTypeOf('number');
    expect(pkg.config?.port).toBeGreaterThan(1024);
  });

  it('DEFAULT_PORT 与 package.json 一致', () => {
    expect(DEFAULT_PORT).toBe(pkg.config?.port);
  });

  it('LOCAL_ORIGIN 用同一个端口', () => {
    expect(LOCAL_ORIGIN).toBe(`http://localhost:${DEFAULT_PORT}`);
  });
});
