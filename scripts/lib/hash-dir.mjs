// Fingerprint of a website directory, used to prove that what gets deployed is what was judged.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = new Set(['data', 'node_modules', '.git']);
export function hashDir(root) {
  const h = createHash('sha256');
  const walk = (dir, name) => {
    for (const x of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (SKIP.has(x.name)) continue;
      const path = `${name}/${x.name}`;
      if (x.isDirectory()) walk(join(dir, x.name), path);
      // Drop \r so Windows and Linux agree on the fingerprint.
      else h.update(path).update('\0').update(readFileSync(join(dir, x.name)).filter((b) => b !== 13)).update('\0');
    }
  };
  walk(root, '');
  return h.digest('hex').slice(0, 16);
}
