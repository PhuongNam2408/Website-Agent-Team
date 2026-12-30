// Cổng duyệt playbook. Agent được tự viết đề xuất, nhưng chỉ cổng này được đổi playbook đang dùng.
//   danh-sach               xem các playbook và phiên bản
//   xet <đề xuất>           chấm bài cũ và bài mới; tốt hơn thì nhận
//   duyet <đề xuất>         người dùng đồng ý (bắt buộc với playbook của agent chấm)
//   tu-choi <đề xuất>       bỏ đề xuất
//   quay-lai <agent/file> [--ve <số>]
//   kiem-tra                tìm playbook bị sửa mà không qua cổng
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { cham } from './cham.mjs';

export const AGENT = ['dieu-phoi', 'thiet-ke', 'frontend', 'backend', 'kiem-thu', 'ha-tang', 'cham-diem'];
const TOI_DA_DONG = 150;
const BI_MAT = [
  [/\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/, 'token GitHub'],
  [/\beyJ[A-Za-z0-9_-]{40,}/, 'token dạng eyJ… (Cloudflare tunnel, JWT)'],
  [/\b\d+\|[A-Za-z0-9]{30,}/, 'token Coolify'],
  [/\b[a-z]+:\/\/[^\s:/@]+:[^\s@<]{4,}@/, 'mật khẩu trong chuỗi kết nối'],
];

const chuan = (s) => s.replaceAll('\r\n', '\n');
const bam = (s) => createHash('sha256').update(chuan(s)).digest('hex').slice(0, 16);

export function moCong(goc = process.cwd()) {
  const P = join(goc, 'playbooks');
  const fileSo = join(P, 'so-cai.json');
  const doc = (f) => chuan(readFileSync(f, 'utf8'));
  const so = () => (existsSync(fileSo) ? JSON.parse(doc(fileSo)) : {});
  const ghiSo = (s) => {
    writeFileSync(fileSo, JSON.stringify(Object.fromEntries(Object.entries(s).sort()), null, 2) + '\n');
    lamMucLuc(s);
  };
  const cacFile = () => AGENT.flatMap((a) => {
    const d = join(P, a);
    return existsSync(d) ? readdirSync(d).filter((f) => /\.(md|json)$/.test(f) && f !== 'MUC-LUC.md').map((f) => `${a}/${f}`) : [];
  });
  const tomTat = (k) => {
    const c = doc(join(P, k));
    return k.endsWith('.json') ? JSON.parse(c).ten : (c.match(/^Dùng khi: (.+)$/m)?.[1] ?? '(thiếu dòng "Dùng khi:")');
  };
  function lamMucLuc(s) {
    for (const a of AGENT) {
      const dong = Object.keys(s).filter((k) => k.startsWith(a + '/') && existsSync(join(P, k))).map((k) => `| [${k.split('/')[1]}](${k.split('/')[1]}) | ${tomTat(k)} | v${s[k].phien_ban} |`);
      if (dong.length) writeFileSync(join(P, a, 'MUC-LUC.md'), `# Playbook của ${a}\n\nFile này do cổng duyệt tự sinh. Đọc cột giữa để chọn đúng playbook rồi mới mở file.\n\n| Playbook | Dùng khi | Phiên bản |\n| --- | --- | --- |\n${dong.join('\n')}\n`);
    }
  }
  function luuBan(k, noiDung, phienBan) {
    const d = join(P, '_lich-su', ...k.split('/'));
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, `v${phienBan}${k.endsWith('.json') ? '.json' : '.md'}`), noiDung);
  }
  function nhan(k, noiDung, them) {
    const s = so();
    const pb = (s[k]?.phien_ban ?? 0) + 1;
    mkdirSync(dirname(join(P, k)), { recursive: true });
    writeFileSync(join(P, k), noiDung);
    luuBan(k, noiDung, pb);
    s[k] = { phien_ban: pb, bam: bam(noiDung), luc: new Date().toISOString(), ...them };
    ghiSo(s);
    return pb;
  }

  function docDeXuat(file) {
    const f = resolve(goc, file);
    const trong = relative(join(P, '_de-xuat'), f).split(sep);
    if (trong[0] === '..' || trong.length !== 2 || !AGENT.includes(trong[0])) throw new Error('Đề xuất phải nằm trong playbooks/_de-xuat/<tên agent>/.');
    const m = doc(f).match(/^---\n([\s\S]*?)\n---\n+([\s\S]*)$/);
    if (!m) throw new Error('Đề xuất thiếu phần đầu nằm giữa hai dòng ---.');
    const dau = Object.fromEntries(m[1].split('\n').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
    return { f, tuAgent: trong[0], dau, than: m[2] };
  }

  // Những lỗi mà cả người dùng cũng không nên bỏ qua.
  function soatHinhThuc({ dau, than, tuAgent }) {
    const loi = [];
    const [a, ten] = (dau.dich ?? '').split('/');
    if (!AGENT.includes(a) || !/^[a-z0-9-]+\.(md|json)$/.test(ten ?? '')) loi.push('Trường "dich" phải có dạng <agent>/<ten-file>.md hoặc .json.');
    else if (a !== tuAgent) loi.push(`Agent ${tuAgent} không được sửa playbook của ${a}.`);
    if (!dau.ly_do) loi.push('Thiếu "ly_do".');
    if (than.split('\n').length > TOI_DA_DONG) loi.push(`Dài quá ${TOI_DA_DONG} dòng. Tách bớt hoặc gộp ý trùng.`);
    for (const [re, ten_] of BI_MAT) if (re.test(than)) loi.push(`Có vẻ chứa bí mật: ${ten_}.`);
    if (ten?.endsWith('.json')) { try { JSON.parse(than); } catch { loi.push('Nội dung không phải JSON hợp lệ.'); } }
    else if (ten && !/^Dùng khi: .+$/m.test(than)) loi.push('Thiếu dòng "Dùng khi: …" để agent biết lúc nào mở playbook này.');
    return loi;
  }

  return {
    async xet(file, in_ = () => {}) {
      const d = docDeXuat(file);
      const loi = soatHinhThuc(d);
      if (loi.length) return { ket_luan: 'LOAI', ly_do: loi };
      if (d.tuAgent === 'cham-diem') return { ket_luan: 'CHO_NGUOI_DUNG', ly_do: ['Đây là playbook của agent chấm. Chỉ người dùng được duyệt, để nó không tự hạ chuẩn.'] };
      const { thang, bai_cu, bai_moi } = d.dau;
      const daCo = existsSync(join(P, d.dau.dich));
      if (!thang || !bai_moi) return { ket_luan: 'CHO_NGUOI_DUNG', ly_do: ['Loại bài này chưa có phép chấm bằng máy (thiếu "thang" hoặc "bai_moi"), nên cần người dùng xem.'] };
      if (daCo && !bai_cu) return { ket_luan: 'LOAI', ly_do: ['Sửa playbook đã có thì phải kèm "bai_cu" để so sánh.'] };
      const fThang = join(P, 'cham-diem', basename(thang));
      if (!existsSync(fThang)) return { ket_luan: 'LOAI', ly_do: [`Không có thang điểm ${thang}.`] };

      // Cổng tự chấm lại cả hai bài. Điểm mà agent tự khai không được tính.
      const tam = mkdtempSync(join(tmpdir(), 'xet-'));
      try {
        const chamBai = async (b, ten) => { const k = await cham({ web: join(resolve(goc, b), 'web'), thang: fThang, ra: join(tam, ten) }); in_(`${ten === 'cu' ? 'Bài làm theo bản cũ ' : 'Bài làm theo bản mới'}: ${k.ket_luan} ${k.diem}/10`); return k; };
        const cu = daCo ? await chamBai(bai_cu, 'cu') : null;
        const moi = await chamBai(bai_moi, 'moi');
        const diem = { diem_cu: cu?.diem ?? null, diem_moi: moi.diem };
        if ([cu, moi].some((k) => k?.ket_luan === 'BLOCKED')) return { ket_luan: 'BLOCKED', ly_do: ['Không chấm được, thường vì thiếu trình duyệt.'], ...diem };
        if (moi.ket_luan !== 'PASS') return { ket_luan: 'LOAI', ly_do: ['Bài làm theo bản mới không đạt thang điểm.'], ...diem };
        if (cu && moi.diem <= cu.diem) return { ket_luan: 'LOAI', ly_do: [`Bản mới (${moi.diem}) không hơn bản cũ (${cu.diem}).`], ...diem };
        const phien_ban = nhan(d.dau.dich, d.than, { ly_do: d.dau.ly_do, nguoi_duyet: 'cham-diem', ...diem });
        rmSync(d.f);
        return { ket_luan: 'NHAN', phien_ban, ly_do: [d.dau.ly_do], ...diem };
      } finally { rmSync(tam, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
    },
    duyet(file) {
      const d = docDeXuat(file);
      const loi = soatHinhThuc(d);
      if (loi.length) return { ket_luan: 'LOAI', ly_do: loi };
      const phien_ban = nhan(d.dau.dich, d.than, { ly_do: d.dau.ly_do, nguoi_duyet: 'nguoi-dung' });
      rmSync(d.f);
      return { ket_luan: 'NHAN', phien_ban, ly_do: [d.dau.ly_do] };
    },
    tuChoi(file) { rmSync(docDeXuat(file).f); return { ket_luan: 'BO', ly_do: ['Đã bỏ đề xuất.'] }; },
    quayLai(k, ve) {
      const s = so();
      if (!s[k]) throw new Error(`Không có playbook ${k}.`);
      const dich = ve ?? s[k].phien_ban - 1;
      const f = join(P, '_lich-su', ...k.split('/'), `v${dich}${k.endsWith('.json') ? '.json' : '.md'}`);
      if (dich < 1 || !existsSync(f)) throw new Error(`Không có bản v${dich} của ${k} để quay lại.`);
      return { ve: dich, phien_ban: nhan(k, doc(f), { ly_do: `Quay lại v${dich}`, nguoi_duyet: 'nguoi-dung' }) };
    },
    kiemTra() {
      const s = so(), co = cacFile();
      return [
        ...co.filter((k) => !s[k]).map((k) => `${k}: có file nhưng chưa từng qua cổng duyệt`),
        ...co.filter((k) => s[k] && bam(doc(join(P, k))) !== s[k].bam).map((k) => `${k}: nội dung khác bản đã duyệt (v${s[k].phien_ban})`),
        ...Object.keys(s).filter((k) => !co.includes(k)).map((k) => `${k}: có trong sổ nhưng file đã mất`),
      ];
    },
    danhSach: () => Object.entries(so()).map(([k, v]) => ({ k, ...v, tom_tat: tomTat(k) })),
    // Chỉ dùng một lần khi dựng đội, để ghi bộ playbook viết tay ban đầu vào sổ.
    ghiNhanBanDau() { for (const k of cacFile()) if (!so()[k]) nhan(k, doc(join(P, k)), { ly_do: 'Bản khởi đầu', nguoi_duyet: 'nguoi-dung' }); },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { positionals: [lenh, doi], values } = parseArgs({ allowPositionals: true, options: { ve: { type: 'string' } } });
  const cong = moCong();
  const bao = (r) => { console.log(`${r.ket_luan}${r.phien_ban ? ` (v${r.phien_ban})` : ''}`); for (const l of r.ly_do) console.log('  ' + l); process.exitCode = ['NHAN', 'BO'].includes(r.ket_luan) ? 0 : 1; };
  try {
    if (lenh === 'danh-sach') for (const x of cong.danhSach()) console.log(`${x.k.padEnd(40)} v${x.phien_ban}  ${x.tom_tat}`);
    else if (lenh === 'xet' && doi) bao(await cong.xet(doi, console.log));
    else if (lenh === 'duyet' && doi) bao(cong.duyet(doi));
    else if (lenh === 'tu-choi' && doi) bao(cong.tuChoi(doi));
    else if (lenh === 'quay-lai' && doi) { const r = cong.quayLai(doi, values.ve ? Number(values.ve) : undefined); console.log(`Đã quay về nội dung v${r.ve}, ghi thành v${r.phien_ban}.`); }
    else if (lenh === 'kiem-tra') { const l = cong.kiemTra(); console.log(l.length ? 'Có playbook lạ:\n  ' + l.join('\n  ') : 'Mọi playbook đều khớp với sổ.'); process.exitCode = l.length ? 1 : 0; }
    else if (lenh === 'ghi-nhan-ban-dau') { cong.ghiNhanBanDau(); console.log('Đã ghi bộ playbook ban đầu vào sổ.'); }
    else { console.error('Dùng: node scripts/playbook.mjs danh-sach | xet <đề xuất> | duyet <đề xuất> | tu-choi <đề xuất> | quay-lai <agent/file> [--ve n] | kiem-tra'); process.exitCode = 64; }
  } catch (e) { console.error('Lỗi: ' + e.message); process.exitCode = 1; }
}
