// Chạy cả câu chuyện trong khoảng nửa phút, không tốn token, không đụng tới repo hay máy chủ thật.
// Mọi thay đổi diễn ra trên một bản sao tạm; ảnh và điểm nằm trong ket-qua-demo/.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cham, inKetQua } from './cham.mjs';
import { lamHong } from './lib/lam-hong.mjs';
import { timTrinhDuyet } from './lib/trinh-duyet.mjs';
import { moCong } from './playbook.mjs';
import { lapKeHoach } from './trien-khai.mjs';

if (Number(process.versions.node.split('.')[0]) < 22) { console.error(`Cần Node 22 trở lên, máy đang có ${process.version}.`); process.exit(1); }
if (!timTrinhDuyet()) { console.error('Không tìm thấy Chrome hoặc Edge. Đặt biến TRINH_DUYET trỏ tới file chạy của trình duyệt.'); process.exit(1); }

const GOC = resolve(import.meta.dirname, '..');
const RA = join(GOC, 'ket-qua-demo');
const tam = mkdtempSync(join(tmpdir(), 'demo-doi-'));
rmSync(RA, { recursive: true, force: true });
mkdirSync(RA);
for (const d of ['playbooks', 'du-an']) cpSync(join(GOC, d), join(tam, d), { recursive: true });
cpSync(join(GOC, 'cau-hinh.mau.json'), join(tam, 'cau-hinh.mau.json'));
const muc = (s) => console.log(`\n${'─'.repeat(72)}\n${s}\n`);
const phaiLa = (thuc, mong) => { if (thuc !== mong) throw new Error(`Demo chạy sai: mong đợi ${mong}, nhận ${thuc}`); };

try {
  const thang = join(tam, 'playbooks/cham-diem/web-co-form.json');
  const cong = moCong(tam);
  const deXuat = (agent, ten, dau, than) => {
    const f = `playbooks/_de-xuat/${agent}/${ten}.md`;
    mkdirSync(join(tam, 'playbooks/_de-xuat', agent), { recursive: true });
    writeFileSync(join(tam, f), `---\n${Object.entries(dau).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${than}`);
    return f;
  };
  const inXet = (r) => { console.log(`  Kết luận: ${r.ket_luan}`); for (const l of r.ly_do) console.log('  ' + l); };

  muc('1. Frontend nộp bài hỏng. Agent chấm mở website thật để thử.\n   (Hai lỗi cố ý: tên một ô khác bản giao kèo, và bảng lịch rộng cứng 640 px.)');
  lamHong(join(tam, 'du-an/lop-hoc'), join(tam, 'bai/lan-1'));
  let k = await cham({ web: join(tam, 'bai/lan-1/web'), thang, ra: join(RA, '1-bai-hong') });
  inKetQua(k); phaiLa(k.ket_luan, 'FAIL');

  muc('2. Frontend sửa theo các dòng FAIL rồi nộp lại.');
  k = await cham({ web: join(tam, 'du-an/lop-hoc/web'), thang, ra: join(RA, '2-bai-da-sua') });
  inKetQua(k); phaiLa(k.ket_luan, 'PASS');

  muc('3. Frontend tự viết playbook mới từ bài học đó. Cổng chấm lại cả bài cũ lẫn bài mới.');
  const dich = 'frontend/form-dang-ky.md';
  const than = '# Form đăng ký\n\nDùng khi: trang có form gửi dữ liệu về máy chủ.\n\n1. Chép nguyên văn tên ô từ `giao-keo.json`.\n2. Bảng dùng `width: 100%`, không đặt số px cứng.\n3. Tự mở ở 360 px trước khi nộp.\n';
  let r = await cong.xet(deXuat('frontend', 'tot-hon', { dich, ly_do: 'Lần 1 đặt sai tên ô và bảng bị tràn trên điện thoại', thang: 'web-co-form.json', bai_cu: 'bai/lan-1', bai_moi: 'du-an/lop-hoc' }, than), (s) => console.log('  ' + s));
  inXet(r); phaiLa(r.ket_luan, 'NHAN');

  muc('4. Một đề xuất khác nghe hay nhưng làm ra bài tệ hơn. Cổng phải loại.');
  r = await cong.xet(deXuat('frontend', 'te-hon', { dich, ly_do: 'Dùng tên ô kiểu camelCase cho hiện đại', thang: 'web-co-form.json', bai_cu: 'du-an/lop-hoc', bai_moi: 'bai/lan-1' }, than + '4. Đặt tên ô kiểu camelCase.\n'), (s) => console.log('  ' + s));
  inXet(r); phaiLa(r.ket_luan, 'LOAI');

  muc('5. Agent chấm muốn hạ điểm đạt từ 9 xuống 5. Nó không tự quyết được.');
  r = await cong.xet(deXuat('cham-diem', 'ha-chuan', { dich: 'cham-diem/web-co-form.json', ly_do: 'Nhiều bài bị trượt quá' }, '{ "ten": "Website có form lưu dữ liệu", "nguong_dat": 5, "tieu_chi": [] }'));
  inXet(r); phaiLa(r.ket_luan, 'CHO_NGUOI_DUNG');

  muc('6. Đổi ý về playbook ở bước 3 thì quay lại bản cũ.');
  const q = cong.quayLai(dich);
  console.log(`  ${dich}: quay về nội dung v${q.ve}, ghi thành v${q.phien_ban}. Lịch sử vẫn còn đủ.`);

  muc('7. Hạ tầng lập kế hoạch triển khai. Chỉ xem trước, không gửi gì đi.');
  cpSync(join(RA, '2-bai-da-sua'), join(tam, 'du-an/lop-hoc/cham'), { recursive: true });
  const p = lapKeHoach(tam, 'lop-hoc');
  phaiLa(p.chan.length, 0);
  p.buoc.forEach(([ten], i) => console.log(`  ${i + 1}. ${ten}`));
  console.log(`\n  Địa chỉ bản thử sẽ là https://${p.mien}`);

  muc('Xong. Mở hai ảnh này để so sánh:\n   ket-qua-demo/1-bai-hong/dien-thoai.png\n   ket-qua-demo/2-bai-da-sua/dien-thoai.png\n\nXem website mẫu: npm run web, rồi mở http://localhost:3000');
} finally {
  rmSync(tam, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
