// Agent chấm điểm gọi file này. Mở website bằng trình duyệt thật, chấm theo một thang điểm, lưu ảnh làm bằng chứng.
//   node scripts/cham.mjs --web <thư mục web> --thang <thang.json> --ra <thư mục kết quả> [--giao-keo <file>]
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { bamThuMuc } from './lib/bam-thu-muc.mjs';
import { chayWeb } from './lib/chay-web.mjs';
import { KIEM } from './lib/kiem-web.mjs';
import { moTrinhDuyet } from './lib/trinh-duyet.mjs';

export async function cham({ web, thang, ra, giaoKeo }) {
  const chuThang = readFileSync(thang, 'utf8').replaceAll('\r\n', '\n');
  const t = JSON.parse(chuThang);
  const fileKeo = giaoKeo ?? join(dirname(resolve(web)), 'giao-keo.json');
  if (!existsSync(fileKeo)) throw new Error(`Không thấy bản giao kèo ở ${fileKeo}`);
  const la = t.tieu_chi.filter((x) => !KIEM[x.ma]).map((x) => x.ma);
  if (la.length) throw new Error(`Thang điểm gọi phép kiểm tra chưa có: ${la.join(', ')}`);

  mkdirSync(ra, { recursive: true });
  const duLieu = mkdtempSync(join(tmpdir(), 'du-lieu-cham-'));
  const matKhau = randomBytes(12).toString('hex');
  const c = { ra, matKhau, giaoKeo: JSON.parse(readFileSync(fileKeo, 'utf8')), luot: randomBytes(3).toString('hex'), web: null };
  const mo = async () => { c.web = await chayWeb(resolve(web), { duLieu, matKhau }); };
  c.khoiDongLai = async () => { await c.web.dung(); await mo(); };

  let td = null, loiMo = null;
  const ket = [];
  try {
    try { await mo(); td = await moTrinhDuyet(); } catch (e) { loiMo = e; }
    c.trang = async (rong = 1200) => {
      if (!td) throw Object.assign(new Error(loiMo?.message ?? 'Không có trình duyệt'), { ma: 'THIEU' });
      const p = await td.trangMoi();
      await p.khungNhin(rong);
      await p.mo(c.web.url);
      return p;
    };
    if (td) await (await c.trang()).chup(join(ra, 'may-tinh.png'), true);
    for (const tc of t.tieu_chi) {
      let kq;
      if (!c.web) kq = { trang_thai: 'BLOCKED', ly_do: loiMo.message.split('\n')[0] };
      else try {
        const { dat, ...con } = await KIEM[tc.ma](c, tc);
        kq = { trang_thai: dat ? 'PASS' : 'FAIL', ...con };
      } catch (e) {
        kq = e.ma === 'THIEU' ? { trang_thai: 'BLOCKED', ly_do: e.message.split('\n')[0] } : { trang_thai: 'FAIL', ly_do: `Phép kiểm tra gặp lỗi: ${e.message.split('\n')[0]}` };
      }
      ket.push({ ma: tc.ma, ten: tc.ten, diem_toi_da: tc.diem, bat_buoc: tc.bat_buoc, ...kq });
    }
  } finally {
    await td?.dong();
    await c.web?.dung();
    rmSync(duLieu, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  const tong = ket.reduce((s, x) => s + x.diem_toi_da, 0);
  const duoc = ket.reduce((s, x) => s + (x.trang_thai === 'PASS' ? x.diem_toi_da : 0), 0);
  const diem = Math.round((duoc / tong) * 100) / 10;
  const truot = ket.some((x) => x.bat_buoc && x.trang_thai === 'FAIL');
  const vuong = ket.some((x) => x.bat_buoc && x.trang_thai === 'BLOCKED');
  // FAIL đứng trước BLOCKED: đã thấy lỗi thật thì trả bài, không chờ thêm điều kiện.
  const ket_luan = truot ? 'FAIL' : vuong ? 'BLOCKED' : diem >= t.nguong_dat ? 'PASS' : 'FAIL';
  const kq = { ket_luan, diem, nguong_dat: t.nguong_dat, thang: t.ten, bam_thang: createHash('sha256').update(chuThang).digest('hex').slice(0, 12), bam_web: bamThuMuc(web), luc: new Date().toISOString(), tieu_chi: ket };
  writeFileSync(join(ra, 'ket-qua.json'), JSON.stringify(kq, null, 2) + '\n');
  writeFileSync(join(ra, 'ket-qua.md'), sangMd(kq));
  return kq;
}

const sangMd = (k) => `# ${k.ket_luan}: ${k.diem}/10

Thang điểm: ${k.thang}. Cần từ ${k.nguong_dat} điểm và đạt mọi mục bắt buộc.

| Kết quả | Tiêu chí | Điểm | Bằng chứng |
| --- | --- | --- | --- |
${k.tieu_chi.map((x) => `| ${x.trang_thai} | ${x.ten}${x.bat_buoc ? '' : ' (không bắt buộc)'} | ${x.trang_thai === 'PASS' ? x.diem_toi_da : 0}/${x.diem_toi_da} | ${x.ly_do.replaceAll('|', '\\|')}${x.anh ? ` [ảnh](${x.anh})` : ''} |`).join('\n')}
`;

export function inKetQua(k, in_ = console.log) {
  for (const x of k.tieu_chi) in_(`  ${x.trang_thai.padEnd(7)} ${x.ten}\n          ${x.ly_do}`);
  in_(`\n  ${k.ket_luan}  ${k.diem}/10 (cần từ ${k.nguong_dat} và đạt mọi mục bắt buộc)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values: v } = parseArgs({ options: { web: { type: 'string' }, thang: { type: 'string' }, ra: { type: 'string' }, 'giao-keo': { type: 'string' } } });
  if (!v.web || !v.thang || !v.ra) { console.error('Cần: --web <thư mục> --thang <file json> --ra <thư mục>'); process.exit(64); }
  const k = await cham({ web: v.web, thang: v.thang, ra: v.ra, giaoKeo: v['giao-keo'] });
  inKetQua(k);
  console.log(`  Bằng chứng: ${v.ra}`);
  process.exit({ PASS: 0, FAIL: 1, BLOCKED: 2 }[k.ket_luan]);
}
