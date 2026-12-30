// Máy chủ của website mẫu. Chỉ dùng Node, không cài thêm gói.
// Dự án thật theo SOW sẽ dùng Next.js và PostgreSQL; bản này gọn để chạy demo được ngay.
import { createServer } from 'node:http';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GOC = dirname(fileURLToPath(import.meta.url));
const CONG_KHAI = join(GOC, 'public');
const DU_LIEU = process.env.THU_MUC_DU_LIEU ?? join(GOC, 'du-lieu');
const KHO = join(DU_LIEU, 'dang-ky.jsonl');
const MAT_KHAU = process.env.MA_QUAN_TRI ?? '';
const LOAI = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const LOP = ['9', '10', '11', '12'];
const BUOI = { 'thu-bay-chieu': 'Chiều thứ Bảy', 'chu-nhat-sang': 'Sáng Chủ nhật' };

export function kiemTra(d) {
  const chu = (x) => (typeof x === 'string' ? x.trim() : '');
  const sach = { ho_ten: chu(d?.ho_ten), lop: chu(d?.lop), so_dien_thoai: chu(d?.so_dien_thoai).replace(/[\s.-]/g, ''), buoi: chu(d?.buoi) };
  const loi = {};
  if (sach.ho_ten.length < 2 || sach.ho_ten.length > 80) loi.ho_ten = 'Nhập tên học sinh, từ 2 đến 80 ký tự.';
  if (!LOP.includes(sach.lop)) loi.lop = 'Chọn lớp con đang học.';
  if (!/^0\d{9}$/.test(sach.so_dien_thoai)) loi.so_dien_thoai = 'Số điện thoại cần đủ 10 số và bắt đầu bằng 0.';
  if (!Object.hasOwn(BUOI, sach.buoi)) loi.buoi = 'Chọn một buổi học thử.';
  return { sach, loi };
}

// Ô bắt đầu bằng = + - @ bị Excel hiểu là công thức, nên thêm dấu nháy phía trước.
export function oCsv(x) {
  let s = String(x);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"', '""')}"`;
}

const doc = async () => {
  try { return (await readFile(KHO, 'utf8')).split('\n').filter(Boolean).map((d) => JSON.parse(d)); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
};
const bam = (s) => createHash('sha256').update(s).digest();
function duocVao(req) {
  if (!MAT_KHAU) return false;
  const m = /^Basic (.+)$/.exec(req.headers.authorization ?? '');
  if (!m) return false;
  const giai = Buffer.from(m[1], 'base64').toString('utf8');
  return timingSafeEqual(bam(giai.slice(giai.indexOf(':') + 1)), bam(MAT_KHAU));
}
async function docThan(req) {
  let than = '';
  for await (const d of req) { than += d; if (than.length > 4096) return null; }
  try { return JSON.parse(than); } catch { return null; }
}

const may = createServer(async (req, res) => {
  const tra = (ma, than, dau = {}) => {
    res.writeHead(ma, { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'content-security-policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'", ...dau });
    res.end(than);
  };
  const json = (ma, o) => tra(ma, JSON.stringify(o), { 'content-type': 'application/json; charset=utf-8' });
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/suc-khoe') return json(200, { ok: true });
    if (pathname === '/api/dang-ky') {
      if (req.method !== 'POST') return json(405, { ok: false });
      const than = await docThan(req);
      if (!than) return json(400, { ok: false, loi: { _chung: 'Dữ liệu gửi lên không đọc được.' } });
      const { sach, loi } = kiemTra(than);
      if (Object.keys(loi).length) return json(422, { ok: false, loi });
      await mkdir(DU_LIEU, { recursive: true });
      await appendFile(KHO, JSON.stringify({ luc: new Date().toISOString(), ...sach }) + '\n');
      return json(201, { ok: true });
    }
    if (pathname === '/quan-tri/dang-ky.csv') {
      if (!duocVao(req)) return tra(401, 'Cần mật khẩu quản trị.', { 'www-authenticate': 'Basic realm="Quan tri", charset="UTF-8"', 'content-type': 'text/plain; charset=utf-8' });
      const dong = (await doc()).map((d) => [d.luc, d.ho_ten, d.lop, d.so_dien_thoai, BUOI[d.buoi] ?? d.buoi].map(oCsv).join(','));
      return tra(200, '\ufeff' + ['Lúc đăng ký,Tên học sinh,Lớp,Số điện thoại,Buổi học thử', ...dong].join('\r\n') + '\r\n', { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="dang-ky.csv"', 'cache-control': 'no-store' });
    }
    const file = normalize(join(CONG_KHAI, pathname === '/' ? 'index.html' : decodeURIComponent(pathname)));
    if (!file.startsWith(CONG_KHAI + sep)) return tra(404, 'Không có trang này.');
    return tra(200, await readFile(file), { 'content-type': LOAI[extname(file)] ?? 'application/octet-stream' });
  } catch (e) {
    if (['ENOENT', 'EISDIR'].includes(e.code)) return tra(404, 'Không có trang này.', { 'content-type': 'text/plain; charset=utf-8' });
    console.error(e);
    return json(500, { ok: false, loi: { _chung: 'Máy chủ gặp lỗi. Thử lại sau ít phút.' } });
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cong = Number(process.env.PORT ?? 3000);
  may.listen(cong, () => {
    console.log(`Website đang chạy ở http://localhost:${cong}`);
    if (!MAT_KHAU) console.log('Trang quản trị đang khoá. Đặt biến MA_QUAN_TRI để mở.');
  });
  for (const t of ['SIGTERM', 'SIGINT']) process.on(t, () => may.close(() => process.exit(0)));
}
