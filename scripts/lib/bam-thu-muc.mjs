// Dấu vân tay của một thư mục web, để biết bản sắp triển khai có đúng là bản đã được chấm không.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BO = new Set(['du-lieu', 'node_modules', '.git']);
export function bamThuMuc(goc) {
  const h = createHash('sha256');
  const di = (d, ten) => {
    for (const x of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (BO.has(x.name)) continue;
      const t = `${ten}/${x.name}`;
      if (x.isDirectory()) di(join(d, x.name), t);
      // Bỏ \r để Windows và Linux ra cùng một dấu.
      else h.update(t).update('\0').update(readFileSync(join(d, x.name)).filter((b) => b !== 13)).update('\0');
    }
  };
  di(goc, '');
  return h.digest('hex').slice(0, 16);
}
