// Drives the Chrome or Edge already installed on this machine through the DevTools protocol.
// No extra packages. Windows always ships with Edge.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function findBrowser() {
  const env = process.env;
  const candidates = [env.BROWSER_PATH];
  if (process.platform === 'win32') {
    for (const root of [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)) {
      candidates.push(join(root, 'Google/Chrome/Application/chrome.exe'), join(root, 'Microsoft/Edge/Application/msedge.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  } else {
    for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) candidates.push(`/usr/bin/${name}`);
  }
  return candidates.find((p) => p && existsSync(p)) ?? null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openBrowser() {
  const path = findBrowser();
  if (!path) throw new Error('Chrome or Edge not found. Set BROWSER_PATH to the browser executable.');
  const profile = mkdtempSync(join(tmpdir(), 'judge-'));
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars'];
  // Chrome refuses to sandbox as root, which only happens in Linux containers.
  if (process.getuid?.() === 0) flags.push('--no-sandbox');
  const child = spawn(path, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => reject(new Error('The browser did not start within 30 seconds.\n' + log.slice(-400))), 30000);
    child.stderr.on('data', (d) => {
      log += d;
      const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    child.once('error', (e) => { clearTimeout(timer); reject(e); });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`The browser exited early (code ${code}).\n${log.slice(-400)}`)); });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('Could not connect to the browser.')); });
  let lastId = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p?.reject(new Error(msg.error.message)); else p?.resolve(msg.result);
    } else for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++lastId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  async function newPage() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    const errors = [];
    listeners.add((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await Promise.all([s('Page.enable'), s('Runtime.enable')]);

    const evaluate = async (expression) => {
      const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const waitFor = async (expression, ms = 5000) => {
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        if (await evaluate(expression).catch(() => false)) return true;
        await sleep(60);
      }
      return false;
    };
    return {
      errors, evaluate, waitFor,
      setViewport: (width, height = 800) => s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }),
      async goto(url) {
        errors.length = 0;
        const r = await s('Page.navigate', { url });
        if (r.errorText) throw new Error(`Could not open ${url}: ${r.errorText}`);
        await waitFor(`location.href !== 'about:blank' && document.readyState === 'complete'`, 15000);
      },
      // Real keystrokes and clicks rather than setting values, so UI bugs show up.
      async type(css, text) {
        await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(css)});if(!e)throw new Error('Field not found: '+${JSON.stringify(css)});e.scrollIntoView({block:'center'});e.focus();e.select?.()})()`);
        await s('Input.insertText', { text });
      },
      async click(css) {
        const at = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(css)});if(!e)throw new Error('Button not found: '+${JSON.stringify(css)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
        for (const type of ['mousePressed', 'mouseReleased']) await s('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
      },
      async screenshot(file, fullPage = false) {
        const extra = {};
        if (fullPage) {
          const { cssContentSize: size } = await s('Page.getLayoutMetrics');
          Object.assign(extra, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } });
        }
        const { data } = await s('Page.captureScreenshot', { format: 'png', ...extra });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
    };
  }

  return {
    newPage,
    async close() {
      const exited = new Promise((r) => child.once('exit', r));
      await Promise.race([send('Browser.close').catch(() => {}), sleep(2000)]);
      await Promise.race([exited, sleep(4000)]);
      if (child.exitCode === null) child.kill('SIGKILL');
      ws.close();
      // Windows keeps files locked for a moment after the browser exits.
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
    },
  };
}
