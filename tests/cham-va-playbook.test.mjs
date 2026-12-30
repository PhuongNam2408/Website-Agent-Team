import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { cham } from '../scripts/cham.mjs';
import { lamHong } from '../scripts/lib/lam-hong.mjs';
import { moCong } from '../scripts/playbook.mjs';
import { lapKeHoach } from '../scripts/trien-khai.mjs';

const GOC = resolve(import.meta.dirname, '..');
const tam = mkdtempSync(join(tmpdir(), 'test-doi-'));
after(() => rmSync(tam, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
for (const d of ['playbooks', 'du-an']) cpSync(join(GOC, d), join(tam, d), { recursive: true });
cpSync(join(GOC, 'cau-hinh.mau.json'), join(tam, 'cau-hinh.mau.json'));
lamHong(join(tam, 'du-an/lop-hoc'), join(tam, 'bai/hong'));
const THANG = join(tam, 'playbooks/cham-diem/web-co-form.json');
const cong = moCong(tam);
const deXuat = (agent, dau, than) => {
  const d = join(tam, 'playbooks/_de-xuat', agent);
  mkdirSync(d, { recursive: true });
  const f = `playbooks/_de-xuat/${agent}/thu.md`;
  writeFileSync(join(tam, f), `---\n${Object.entries(dau).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${than}`);
  return f;
};
const THAN = '# Form\n\nDùng khi: thử nghiệm.\n';
const dich = 'frontend/form-dang-ky.md';

test('website tốt được PASS và có ảnh', async () => {
  const k = await cham({ web: join(tam, 'du-an/lop-hoc/web'), thang: THANG, ra: join(tam, 'ra/tot') });
  assert.equal(k.ket_luan, 'PASS', JSON.stringify(k.tieu_chi.filter((x) => x.trang_thai !== 'PASS')));
  assert.ok(existsSync(join(tam, 'ra/tot/dien-thoai.png')));
});
test('website cố tình làm hỏng bị FAIL đúng chỗ', async () => {
  const k = await cham({ web: join(tam, 'bai/hong/web'), thang: THANG, ra: join(tam, 'ra/hong') });
  assert.equal(k.ket_luan, 'FAIL');
  const theo = Object.fromEntries(k.tieu_chi.map((x) => [x.ma, x.trang_thai]));
  assert.deepEqual([theo['khop-giao-keo'], theo['gui-form'], theo['vua-dien-thoai'], theo['giu-du-lieu'], theo['tra-ve-200']], ['FAIL', 'FAIL', 'FAIL', 'BLOCKED', 'PASS']);
});
test('thiếu trình duyệt thì BLOCKED, không phải PASS', async () => {
  const cu = process.env.TRINH_DUYET;
  process.env.TRINH_DUYET = process.execPath; // có file, nhưng không phải trình duyệt
  try { assert.equal((await cham({ web: join(tam, 'du-an/lop-hoc/web'), thang: THANG, ra: join(tam, 'ra/thieu') })).ket_luan, 'BLOCKED'); }
  finally { if (cu === undefined) delete process.env.TRINH_DUYET; else process.env.TRINH_DUYET = cu; }
});
test('bản kém hơn bị loại, bản tốt hơn được nhận, rồi quay lại được', async () => {
  const goc = readFileSync(join(tam, 'playbooks', dich), 'utf8');
  const kem = await cong.xet(deXuat('frontend', { dich, ly_do: 'x', thang: 'web-co-form.json', bai_cu: 'du-an/lop-hoc', bai_moi: 'bai/hong' }, THAN));
  assert.equal(kem.ket_luan, 'LOAI');
  assert.equal(readFileSync(join(tam, 'playbooks', dich), 'utf8'), goc);
  const hon = await cong.xet(deXuat('frontend', { dich, ly_do: 'x', thang: 'web-co-form.json', bai_cu: 'bai/hong', bai_moi: 'du-an/lop-hoc' }, THAN));
  assert.equal(hon.ket_luan, 'NHAN');
  assert.equal(readFileSync(join(tam, 'playbooks', dich), 'utf8'), THAN);
  cong.quayLai(dich);
  assert.equal(readFileSync(join(tam, 'playbooks', dich), 'utf8'), goc);
  assert.deepEqual(cong.kiemTra(), []);
});
test('bằng điểm thì không đổi', async () => {
  const r = await cong.xet(deXuat('frontend', { dich, ly_do: 'x', thang: 'web-co-form.json', bai_cu: 'du-an/lop-hoc', bai_moi: 'du-an/lop-hoc' }, THAN));
  assert.equal(r.ket_luan, 'LOAI');
});
test('playbook của agent chấm luôn chờ người dùng', async () => {
  const f = deXuat('cham-diem', { dich: 'cham-diem/web-co-form.json', ly_do: 'hạ chuẩn' }, readFileSync(THANG, 'utf8').replace('"nguong_dat": 9', '"nguong_dat": 2'));
  assert.equal((await cong.xet(f)).ket_luan, 'CHO_NGUOI_DUNG');
  assert.equal(JSON.parse(readFileSync(THANG, 'utf8')).nguong_dat, 9);
});
test('đề xuất có bí mật, sai chủ, hoặc leo thư mục bị loại', async () => {
  assert.match((await cong.xet(deXuat('ha-tang', { dich: 'ha-tang/a.md', ly_do: 'x' }, THAN + 'ghp_' + 'a'.repeat(36)))).ly_do[0], /bí mật/);
  assert.match((await cong.xet(deXuat('frontend', { dich: 'cham-diem/cach-cham.md', ly_do: 'x' }, THAN))).ly_do[0], /không được sửa/);
  assert.equal((await cong.xet(deXuat('frontend', { dich: 'frontend/../../x.md', ly_do: 'x' }, THAN))).ket_luan, 'LOAI');
  await assert.rejects(cong.xet('playbooks/frontend/form-dang-ky.md'), /_de-xuat/);
});
test('sửa lén playbook bị phát hiện', () => {
  writeFileSync(join(tam, 'playbooks/backend/luu-dang-ky.md'), 'sửa lén');
  assert.equal(cong.kiemTra().length, 1);
});
test('chỉ triển khai đúng bản đã được chấm PASS', async () => {
  await cham({ web: join(tam, 'du-an/lop-hoc/web'), thang: THANG, ra: join(tam, 'du-an/lop-hoc/cham') });
  assert.deepEqual(lapKeHoach(tam, 'lop-hoc').chan, []);
  writeFileSync(join(tam, 'du-an/lop-hoc/web/public/them.css'), 'a{}');
  assert.match(lapKeHoach(tam, 'lop-hoc').chan[0], /đã đổi/);
});
