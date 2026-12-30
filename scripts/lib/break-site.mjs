// Makes a deliberately broken copy of a website, to check that the judge catches it.
// Both bugs are common in real life: a field name that differs from the contract, and a fixed-width table.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function breakSite(projectDir, target) {
  cpSync(join(projectDir, 'web'), join(target, 'web'), { recursive: true, filter: (f) => !/[\\/]data([\\/]|$)/.test(f.slice(projectDir.length)) });
  cpSync(join(projectDir, 'contract.json'), join(target, 'contract.json'));
  const replace = (file, from, to) => {
    const f = join(target, 'web', 'public', file);
    const s = readFileSync(f, 'utf8');
    if (!s.includes(from)) throw new Error(`Text to break not found in ${file}: ${from}`);
    writeFileSync(f, s.replaceAll(from, to));
  };
  replace('index.html', 'name="parent_phone"', 'name="parentPhone"');
  replace('index.html', 'id="error-parent_phone"', 'id="error-parentPhone"');
  replace('style.css', 'table { width: 100%;', 'table { width: 640px;');
}
