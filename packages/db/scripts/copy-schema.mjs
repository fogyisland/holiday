import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, '..', 'dist');
mkdirSync(dist, { recursive: true });
for (const file of ['schema.sql', 'schema.mysql.sql']) {
  copyFileSync(join(root, '..', 'src', file), join(dist, file));
}
console.log('[db] schema resources copied to dist');
