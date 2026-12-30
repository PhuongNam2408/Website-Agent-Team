// Test của agent kiem-thu cho website lớp học. Chạy máy chủ thật ở cổng trống.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chayWeb } from '../../../scripts/lib/chay-web.mjs';

const WEB = fileURLToPath(new URL('../web', import.meta.url));
const dung = { ho_ten: 'Trần Bảo', lop: '10', so_dien_thoai: '0912 345 678', buoi: 'chu-nhat-sang' };
let web, duLieu;
before(async () => { duLieu = mkdtempSync(join(tmpdir(), 'kt-')); web = await chayWeb(WEB, { duLieu, matKhau: 'mat-khau-thu' }); });
after(async () => { await web.dung(); rmSync(duLieu, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });

const gui = (than) => fetch(web.url + '/api/dang-ky', { method: 'POST', body: typeof than === 'string' ? than : JSON.stringify(than) });
const ds = (mk) => fetch(web.url + '/quan-tri/dang-ky.csv', mk ? { headers: { authorization: 'Basic ' + Buffer.from('co:' + mk).toString('base64') } } : {});

test('dữ liệu đúng được lưu, số điện thoại bỏ dấu cách', async () => {
  assert.equal((await gui(dung)).status, 201);
  const chu = await (await ds('mat-khau-thu')).text();
  assert.match(chu, /"Trần Bảo","10","0912345678","Sáng Chủ nhật"/);
});
for (const o of Object.keys(dung)) test(`bỏ trống ${o} thì báo lỗi đúng ô đó`, async () => {
  const r = await gui({ ...dung, [o]: '' });
  assert.equal(r.status, 422);
  assert.deepEqual(Object.keys((await r.json()).loi), [o]);
});
test('số điện thoại sai và giá trị lạ bị chặn', async () => {
  assert.equal((await gui({ ...dung, so_dien_thoai: '12345' })).status, 422);
  assert.equal((await gui({ ...dung, buoi: 'constructor' })).status, 422);
});
test('ô CSV không chạy như công thức Excel', async () => {
  assert.equal((await gui({ ...dung, ho_ten: '=1+1' })).status, 201);
  assert.ok((await (await ds('mat-khau-thu')).text()).includes(`"'=1+1"`));
});
test('nội dung hỏng hoặc quá dài không làm máy chủ chết', async () => {
  assert.equal((await gui('không phải json')).status, 400);
  assert.equal((await gui({ ...dung, ho_ten: 'a'.repeat(9000) })).status, 400);
  assert.equal((await fetch(web.url + '/suc-khoe')).status, 200);
});
test('danh sách chỉ mở được khi đúng mật khẩu', async () => {
  assert.equal((await ds()).status, 401);
  assert.equal((await ds('sai')).status, 401);
});
test('không đọc được file ngoài thư mục public', async () => {
  const r = await fetch(web.url + '/..%2fmay-chu.mjs');
  assert.equal(r.status, 404);
});
