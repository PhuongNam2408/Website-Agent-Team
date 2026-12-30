// Tạo một bản website hỏng có chủ đích, để thử xem người chấm có bắt được không.
// Hai lỗi đều là lỗi hay gặp thật: đặt tên ô khác giao kèo, và bảng đặt bề rộng cứng.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function lamHong(duAnGoc, dich) {
  cpSync(join(duAnGoc, 'web'), join(dich, 'web'), { recursive: true, filter: (f) => !/[\\/]du-lieu([\\/]|$)/.test(f) });
  cpSync(join(duAnGoc, 'giao-keo.json'), join(dich, 'giao-keo.json'));
  const thay = (file, cu, moi) => {
    const f = join(dich, 'web', 'public', file);
    const s = readFileSync(f, 'utf8');
    if (!s.includes(cu)) throw new Error(`Không thấy đoạn cần làm hỏng trong ${file}: ${cu}`);
    writeFileSync(f, s.replaceAll(cu, moi));
  };
  thay('index.html', 'name="so_dien_thoai"', 'name="soDienThoai"');
  thay('index.html', 'id="loi-so_dien_thoai"', 'id="loi-soDienThoai"');
  thay('kieu.css', 'table { width: 100%;', 'table { width: 640px;');
}
