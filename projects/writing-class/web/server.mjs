// Server for the sample website. Plain Node, no packages.
// Real projects will use Next.js and PostgreSQL. This one stays small so the demo runs immediately.
import { createServer } from 'node:http';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR ?? join(ROOT, 'data');
const STORE = join(DATA_DIR, 'signups.jsonl');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const GRADES = ['9', '10', '11', '12'];
const SESSIONS = { 'saturday-afternoon': 'Saturday afternoon', 'sunday-morning': 'Sunday morning' };

function validate(d) {
  const str = (x) => (typeof x === 'string' ? x.trim() : '');
  const clean = { student_name: str(d?.student_name), grade: str(d?.grade), parent_phone: str(d?.parent_phone).replace(/[\s.-]/g, ''), session: str(d?.session) };
  const errors = {};
  if (clean.student_name.length < 2 || clean.student_name.length > 80) errors.student_name = 'Enter the student name, 2 to 80 characters.';
  if (!GRADES.includes(clean.grade)) errors.grade = 'Choose a grade.';
  if (!/^0\d{9}$/.test(clean.parent_phone)) errors.parent_phone = 'Enter a phone number with 10 digits, starting with 0.';
  if (!Object.hasOwn(SESSIONS, clean.session)) errors.session = 'Choose a trial session.';
  return { clean, errors };
}

// Excel runs cells that start with = + - @ as formulas, so those get a leading quote.
function csvCell(x) {
  let s = String(x);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"', '""')}"`;
}

const readAll = async () => {
  try { return (await readFile(STORE, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line)); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
};
const sha = (s) => createHash('sha256').update(s).digest();
function isAdmin(req) {
  if (!ADMIN_PASSWORD) return false;
  const m = /^Basic (.+)$/.exec(req.headers.authorization ?? '');
  if (!m) return false;
  const decoded = Buffer.from(m[1], 'base64').toString('utf8');
  return timingSafeEqual(sha(decoded.slice(decoded.indexOf(':') + 1)), sha(ADMIN_PASSWORD));
}
async function readBody(req) {
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > 4096) return null; }
  try { return JSON.parse(body); } catch { return null; }
}

const server = createServer(async (req, res) => {
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'content-security-policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'", ...headers });
    res.end(body);
  };
  const json = (status, o) => send(status, JSON.stringify(o), { 'content-type': 'application/json; charset=utf-8' });
  const text = { 'content-type': 'text/plain; charset=utf-8' };
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/health') return json(200, { ok: true });
    if (pathname === '/api/signups') {
      if (req.method !== 'POST') return json(405, { ok: false });
      const body = await readBody(req);
      if (!body) return json(400, { ok: false, errors: { _general: 'The data sent could not be read.' } });
      const { clean, errors } = validate(body);
      if (Object.keys(errors).length) return json(422, { ok: false, errors });
      await mkdir(DATA_DIR, { recursive: true });
      await appendFile(STORE, JSON.stringify({ at: new Date().toISOString(), ...clean }) + '\n');
      return json(201, { ok: true });
    }
    if (pathname === '/admin/signups.csv') {
      if (!isAdmin(req)) return send(401, 'Admin password required.', { ...text, 'www-authenticate': 'Basic realm="Admin", charset="UTF-8"' });
      const rows = (await readAll()).map((d) => [d.at, d.student_name, d.grade, d.parent_phone, SESSIONS[d.session] ?? d.session].map(csvCell).join(','));
      return send(200, '\ufeff' + ['Signed up at,Student name,Grade,Phone,Trial session', ...rows].join('\r\n') + '\r\n', { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="signups.csv"', 'cache-control': 'no-store' });
    }
    const file = normalize(join(PUBLIC, pathname === '/' ? 'index.html' : decodeURIComponent(pathname)));
    if (!file.startsWith(PUBLIC + sep)) return send(404, 'Page not found.', text);
    return send(200, await readFile(file), { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  } catch (e) {
    if (['ENOENT', 'EISDIR'].includes(e.code)) return send(404, 'Page not found.', text);
    console.error(e);
    return json(500, { ok: false, errors: { _general: 'The server hit an error. Try again in a few minutes.' } });
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => {
  console.log(`Website running at http://localhost:${port}`);
  if (!ADMIN_PASSWORD) console.log('The admin list is locked. Set ADMIN_PASSWORD to open it.');
});
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)));
