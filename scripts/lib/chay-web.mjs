// Khởi động website ở cổng trống với thư mục dữ liệu riêng, để chấm mà không đụng dữ liệu thật.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';

const congTrong = () => new Promise((ok, loi) => {
  const s = createServer();
  s.once('error', loi);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

export async function chayWeb(thuMucWeb, { duLieu, matKhau }) {
  const cong = await congTrong();
  const tp = spawn(process.execPath, [join(thuMucWeb, 'may-chu.mjs')], {
    env: { ...process.env, PORT: String(cong), THU_MUC_DU_LIEU: duLieu, MA_QUAN_TRI: matKhau },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let nhatKy = '';
  tp.stdout.on('data', (d) => (nhatKy += d));
  tp.stderr.on('data', (d) => (nhatKy += d));
  const url = `http://127.0.0.1:${cong}`;
  for (let i = 0; i < 100; i++) {
    if (tp.exitCode !== null) throw new Error('Website không khởi động được:\n' + nhatKy.slice(-600));
    try { if ((await fetch(url + '/suc-khoe')).ok) break; } catch {}
    if (i === 99) { tp.kill(); throw new Error('Website không trả lời sau 10 giây.\n' + nhatKy.slice(-600)); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    url,
    dung: () => new Promise((r) => { if (tp.exitCode !== null) return r(); tp.once('exit', r); tp.kill(); }),
  };
}
