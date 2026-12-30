// Starts a website on a free port with its own data directory, so judging never touches real data.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';

const freePort = () => new Promise((resolve, reject) => {
  const s = createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

export async function runSite(webDir, { dataDir, adminPassword }) {
  const port = await freePort();
  const child = spawn(process.execPath, [join(webDir, 'server.mjs')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: adminPassword },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('The website failed to start:\n' + log.slice(-600));
    try { if ((await fetch(url + '/health')).ok) break; } catch {}
    if (i === 99) { child.kill(); throw new Error('The website did not respond within 10 seconds.\n' + log.slice(-600)); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    url,
    stop: () => new Promise((r) => { if (child.exitCode !== null) return r(); child.once('exit', r); child.kill(); }),
  };
}
