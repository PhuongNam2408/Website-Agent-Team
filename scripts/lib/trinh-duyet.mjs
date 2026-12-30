// Điều khiển Chrome hoặc Edge có sẵn trên máy qua giao thức DevTools.
// Không cần cài thêm gói nào. Windows luôn có sẵn Edge.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function timTrinhDuyet() {
  const e = process.env;
  const ung = [e.TRINH_DUYET];
  if (process.platform === 'win32') {
    for (const goc of [e.PROGRAMFILES, e['PROGRAMFILES(X86)'], e.LOCALAPPDATA].filter(Boolean)) {
      ung.push(join(goc, 'Google/Chrome/Application/chrome.exe'), join(goc, 'Microsoft/Edge/Application/msedge.exe'));
    }
  } else if (process.platform === 'darwin') {
    ung.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  } else {
    for (const ten of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) ung.push(`/usr/bin/${ten}`);
  }
  return ung.find((p) => p && existsSync(p)) ?? null;
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

export async function moTrinhDuyet() {
  const duongDan = timTrinhDuyet();
  if (!duongDan) throw Object.assign(new Error('Không tìm thấy Chrome hoặc Edge. Đặt biến TRINH_DUYET trỏ tới file chạy của trình duyệt.'), { ma: 'THIEU_TRINH_DUYET' });
  const hoSo = mkdtempSync(join(tmpdir(), 'cham-'));
  const co = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${hoSo}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--lang=vi'];
  // Chrome không cho root dùng sandbox; chỉ gặp trong container Linux.
  if (process.getuid?.() === 0) co.push('--no-sandbox');
  const tp = spawn(duongDan, [...co, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((ok, loi) => {
    let dem = '';
    const hen = setTimeout(() => loi(new Error('Trình duyệt không khởi động trong 30 giây.\n' + dem.slice(-400))), 30000);
    tp.stderr.on('data', (d) => {
      dem += d;
      const m = dem.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(hen); ok(m[1]); }
    });
    tp.once('error', (x) => { clearTimeout(hen); loi(x); });
    tp.once('exit', (c) => { clearTimeout(hen); loi(new Error(`Trình duyệt thoát sớm (mã ${c}).\n${dem.slice(-400)}`)); });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((ok, loi) => { ws.onopen = ok; ws.onerror = () => loi(new Error('Không nối được với trình duyệt.')); });
  let so = 0;
  const cho = new Map();
  const nghe = new Set();
  ws.onmessage = ({ data }) => {
    const t = JSON.parse(data);
    if (t.id) {
      const c = cho.get(t.id);
      cho.delete(t.id);
      if (t.error) c?.loi(new Error(t.error.message)); else c?.ok(t.result);
    } else for (const f of nghe) f(t);
  };
  const goi = (method, params = {}, sessionId) => new Promise((ok, loi) => {
    const id = ++so;
    cho.set(id, { ok, loi });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  async function trangMoi() {
    const { targetId } = await goi('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await goi('Target.attachToTarget', { targetId, flatten: true });
    const g = (m, p) => goi(m, p, sessionId);
    const loi = [];
    nghe.add((t) => {
      if (t.sessionId !== sessionId) return;
      if (t.method === 'Runtime.exceptionThrown') loi.push(t.params.exceptionDetails.exception?.description ?? t.params.exceptionDetails.text);
      if (t.method === 'Runtime.consoleAPICalled' && t.params.type === 'error') loi.push(t.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await Promise.all([g('Page.enable'), g('Runtime.enable')]);

    const chay = async (bieuThuc) => {
      const r = await g('Runtime.evaluate', { expression: bieuThuc, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const choDen = async (bieuThuc, ms = 5000) => {
      const han = Date.now() + ms;
      while (Date.now() < han) {
        if (await chay(bieuThuc).catch(() => false)) return true;
        await ngu(60);
      }
      return false;
    };
    return {
      loi, chay, choDen,
      khungNhin: (rong, cao = 800) => g('Emulation.setDeviceMetricsOverride', { width: rong, height: cao, deviceScaleFactor: 1, mobile: rong < 600 }),
      async mo(url) {
        loi.length = 0;
        const r = await g('Page.navigate', { url });
        if (r.errorText) throw new Error(`Không mở được ${url}: ${r.errorText}`);
        await choDen(`location.href !== 'about:blank' && document.readyState === 'complete'`, 15000);
      },
      // Gõ phím và bấm chuột thật, không gán thẳng giá trị, để lỗi của giao diện lộ ra.
      async go(css, chu) {
        await chay(`(()=>{const e=document.querySelector(${JSON.stringify(css)});if(!e)throw new Error('Không thấy ô '+${JSON.stringify(css)});e.scrollIntoView({block:'center'});e.focus();e.select?.()})()`);
        await g('Input.insertText', { text: chu });
      },
      async bam(css) {
        const o = await chay(`(()=>{const e=document.querySelector(${JSON.stringify(css)});if(!e)throw new Error('Không thấy nút '+${JSON.stringify(css)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        for (const type of ['mousePressed', 'mouseReleased']) await g('Input.dispatchMouseEvent', { type, ...o, button: 'left', clickCount: 1 });
      },
      async chup(file, caTrang = false) {
        const them = {};
        if (caTrang) {
          const { cssContentSize: s } = await g('Page.getLayoutMetrics');
          Object.assign(them, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: s.width, height: s.height, scale: 1 } });
        }
        const { data } = await g('Page.captureScreenshot', { format: 'png', ...them });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      dong: () => goi('Target.closeTarget', { targetId }),
    };
  }

  return {
    trangMoi,
    async dong() {
      const het = new Promise((r) => tp.once('exit', r));
      await Promise.race([goi('Browser.close').catch(() => {}), ngu(2000)]);
      await Promise.race([het, ngu(4000)]);
      if (tp.exitCode === null) tp.kill('SIGKILL');
      ws.close();
      // Windows giữ khoá file thêm một chút sau khi trình duyệt thoát.
      try { rmSync(hoSo, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
    },
  };
}
