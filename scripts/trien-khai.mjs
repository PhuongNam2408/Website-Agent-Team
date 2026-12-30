// Lập kế hoạch đưa website lên Coolify. Bản demo chỉ XEM TRƯỚC, không gửi gì tới máy chủ.
//   node scripts/trien-khai.mjs --du-an lop-hoc [--ban thu|chinh]
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { bamThuMuc } from './lib/bam-thu-muc.mjs';

export function lapKeHoach(goc, duAn, ban = 'thu') {
  if (!/^[a-z0-9-]+$/.test(duAn)) throw new Error('Tên dự án chỉ gồm chữ thường, số và dấu gạch ngang.');
  const D = join(goc, 'du-an', duAn);
  const t = JSON.parse(readFileSync(join(D, 'trien-khai.json'), 'utf8'));
  const fCh = ['cau-hinh.json', 'cau-hinh.mau.json'].map((f) => join(goc, f)).find((f) => existsSync(f));
  const ch = JSON.parse(readFileSync(fCh, 'utf8'));
  const image = `${ch.kho_image}/${t.ten}`;
  const chan = [];
  const fKq = join(D, 'cham', 'ket-qua.json');
  if (!existsSync(fKq)) chan.push('Website chưa được chấm.');
  else {
    const k = JSON.parse(readFileSync(fKq, 'utf8'));
    if (k.ket_luan !== 'PASS') chan.push(`Lần chấm gần nhất là ${k.ket_luan}, chưa được triển khai.`);
    else if (k.bam_web !== bamThuMuc(join(D, 'web'))) chan.push('Mã đã đổi sau lần chấm gần nhất. Chấm lại rồi mới triển khai.');
  }
  const cong = readFileSync(join(D, 'web', 'Dockerfile'), 'utf8').match(/^EXPOSE (\d+)/m)?.[1];
  if (Number(cong) !== t.cong) chan.push(`Dockerfile mở cổng ${cong}, còn trien-khai.json ghi ${t.cong}.`);
  const con = t.ten_mien_con[ban];
  if (!con) chan.push(`Không có tên miền con cho bản "${ban}".`);
  const mien = `${con}.${ch.ten_mien}`;
  const ten = `${t.ten}-${ban}`;
  return {
    chan, mien, dungMau: fCh.endsWith('cau-hinh.mau.json'),
    buoc: [
      ['Kiểm tra Pi còn đủ RAM và thẻ nhớ', null],
      ['GitHub Actions build image ARM64, đẩy lên GHCR', { image: `${image}:${ban}` }],
      ['Tạo ứng dụng trên Coolify', { goi: 'POST /api/v1/applications/dockerimage', than: { name: ten, environment_name: ban, docker_registry_image_name: image, docker_registry_image_tag: ban, domains: `https://${mien}`, ports_exposes: String(t.cong), instant_deploy: false } }],
      ['Gắn ổ đĩa để giữ dữ liệu', { ten: `${t.o_dia.ten}-${ban}`, gan_vao: t.o_dia.gan_vao }],
      ['Đặt biến môi trường, giá trị do bạn nhập trên Coolify', { ten: t.bien_moi_truong }],
      ['Triển khai, chờ tới khi báo healthy', null],
      ['Mở địa chỉ thật, và mở lại các website cũ', { url: `https://${mien}` }],
    ],
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values: v } = parseArgs({ options: { 'du-an': { type: 'string' }, ban: { type: 'string', default: 'thu' }, that: { type: 'boolean' } } });
  if (!v['du-an']) { console.error('Cần: --du-an <tên>'); process.exit(64); }
  const k = lapKeHoach(process.cwd(), v['du-an'], v.ban);
  if (k.chan.length) { console.log('CHƯA triển khai được:'); for (const c of k.chan) console.log('  ' + c); process.exit(1); }
  console.log(`XEM TRƯỚC, chưa gửi gì đi. Website sẽ ở https://${k.mien}\n`);
  if (k.dungMau) console.log('Đang dùng cấu hình mẫu. Chép cau-hinh.mau.json thành cau-hinh.json để thấy tên miền thật.\n');
  k.buoc.forEach(([ten, ct], i) => { console.log(`  ${i + 1}. ${ten}`); if (ct) console.log('     ' + JSON.stringify(ct)); });
  if (v.that) { console.error('\nBản demo chưa nối với Coolify thật, nên --that không làm gì.'); process.exit(1); }
}
