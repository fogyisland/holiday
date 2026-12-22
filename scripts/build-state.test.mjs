import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkBuildState,
  computeSourceFingerprint,
  readBuildFingerprint,
  writeBuildFingerprint,
} from './build-state.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(scriptDir, '..');

function writeFile(root, relativePath, content = '// stub\n') {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, 'utf8');
}

function createWorkspace() {
  const root = mkdtempSync(join(tmpdir(), 'holiday-build-state-'));
  writeFile(root, 'package.json', '{"name":"fixture"}\n');
  writeFile(root, 'package-lock.json', '{"lockfileVersion":3}\n');
  writeFile(root, 'apps/api/src/server.ts', 'export const version = 1;\n');
  writeFile(root, 'apps/web/src/app/page.tsx', 'export default function Page() { return null; }\n');
  writeFile(root, 'packages/shared/src/index.ts', 'export const shared = 1;\n');
  writeFile(root, 'apps/api/dist/server.js', '// built api\n');
  writeFile(root, 'packages/shared/dist/index.js', '// built shared\n');
  writeFile(root, 'packages/db/dist/index.js', '// built db\n');
  writeFile(root, 'apps/web/.next/BUILD_ID', 'build-1\n');
  return root;
}

test('缺少构建指纹时判定为旧版构建产物', () => {
  const root = createWorkspace();
  try {
    const state = checkBuildState(root);
    assert.equal(state.isFresh, false);
    assert.match(state.reason, /构建指纹/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('写入指纹后构建新鲜，修改源码后判定过期', () => {
  const root = createWorkspace();
  try {
    writeBuildFingerprint(root);
    assert.equal(readBuildFingerprint(root), computeSourceFingerprint(root));
    assert.equal(checkBuildState(root).isFresh, true);

    writeFile(root, 'apps/web/src/app/page.tsx', 'export default function Page() { return "new"; }\n');
    const stale = checkBuildState(root);
    assert.equal(stale.isFresh, false);
    assert.match(stale.reason, /源码已更新/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('指纹忽略 dist、.next 与 tsbuildinfo 等构建期文件', () => {
  const root = createWorkspace();
  try {
    writeBuildFingerprint(root);
    const fingerprint = readBuildFingerprint(root);

    writeFile(root, 'apps/api/dist/server.js', '// rebuilt api\n');
    writeFile(root, 'apps/web/.next/BUILD_ID', 'build-2\n');
    writeFile(root, 'apps/web/tsconfig.tsbuildinfo', '{"version":"changed"}\n');
    writeFile(root, 'apps/web/next-env.d.ts', '// generated\n');

    assert.equal(readBuildFingerprint(root), fingerprint);
    assert.equal(computeSourceFingerprint(root), fingerprint);
    assert.equal(checkBuildState(root).isFresh, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('仅 API 模式下不要求站点 BUILD_ID', () => {
  const root = createWorkspace();
  try {
    writeBuildFingerprint(root);
    rmSync(join(root, 'apps/web/.next'), { recursive: true, force: true });
    assert.equal(checkBuildState(root).isFresh, false);
    assert.equal(checkBuildState(root, { webAppDir: null }).isFresh, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('启动入口统一复用源码指纹校验，避免覆盖上传后继续运行旧页面', () => {
  const startSource = readFileSync(join(repoRoot, 'scripts/start.mjs'), 'utf8');
  const apiShell = readFileSync(join(repoRoot, 'scripts/api.sh'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));

  assert.match(startSource, /checkBuildState/);
  assert.match(startSource, /runNpm\(\['run', 'build'\]/);
  assert.match(apiShell, /exec node "\$REPO_ROOT\/scripts\/start\.mjs"/);
  assert.equal(manifest.scripts.postbuild, 'node scripts/build-state.mjs write');
});
