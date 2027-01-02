// Server for the Quán Hiên website: serves the page, saves table bookings, gives the owner a CSV list.
// Plain Node 22, no packages. Names, paths and status codes follow ../contract.json.
import { createHash, timingSafeEqual } from 'node:crypto';
import { constants } from 'node:fs';
import { access, appendFile, mkdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || join(ROOT, 'data');
const STORE = join(DATA_DIR, 'bookings.jsonl');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '';

const MAX_BODY = 4096;
// Two limits protect the disk: one per visitor address, one for the whole file in case many addresses are used.
const MAX_PER_ADDRESS = 20;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_STORE_BYTES = 10 * 1024 * 1024;

const TIMES = Array.from({ length: 15 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`);
const GUESTS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const DAYS_AHEAD = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const HANOI_OFFSET_MS = 7 * 60 * 60 * 1000; // Vietnam is UTC+7 all year.

const MESSAGES = {
  unreadable: 'Thông tin gửi lên bị lỗi hoặc quá dài. Bạn tải lại trang rồi điền lại, hoặc gọi 0900 000 000.',
  tooMany: 'Có quá nhiều lượt đặt bàn từ mạng của bạn. Bạn thử lại sau một giờ, hoặc gọi 0900 000 000.',
  serverError: 'Quán chưa nhận được đặt bàn do lỗi máy chủ. Bạn thử lại sau ít phút, hoặc gọi 0900 000 000.',
};

// ---------- Validation ----------

const hanoiTime = (ms) => new Date(ms + HANOI_OFFSET_MS).toISOString(); // Read only the digits; the "Z" is not meaningful.
const length = (s) => [...s].length;

function isRealDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

function validate(input, now = Date.now()) {
  // NFC: some keyboards send Vietnamese accents as separate characters, which would inflate the length.
  const text = (name) => (Object.hasOwn(input, name) && typeof input[name] === 'string' ? input[name].normalize('NFC') : '');
  const booking = {
    customer_name: text('customer_name').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').trim(),
    phone: text('phone').replace(/[\s.-]/g, ''),
    date: text('date').trim(),
    time: text('time').trim(),
    guests: text('guests').trim(),
    note: text('note').replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '').trim(),
  };
  const errors = {};

  if (length(booking.customer_name) < 2 || length(booking.customer_name) > 80) errors.customer_name = 'Bạn nhập tên, từ 2 đến 80 ký tự.';
  if (!/^0\d{9}$/.test(booking.phone)) errors.phone = 'Số điện thoại cần đủ 10 chữ số và bắt đầu bằng 0.';

  const today = hanoiTime(now).slice(0, 10);
  const lastDay = hanoiTime(now + DAYS_AHEAD * DAY_MS).slice(0, 10);
  if (!booking.date) errors.date = 'Bạn chọn ngày đến.';
  else if (!isRealDate(booking.date)) errors.date = 'Ngày này không đúng, bạn chọn lại ngày đến.';
  else if (booking.date < today || booking.date > lastDay) errors.date = `Bạn chọn ngày từ hôm nay đến ${DAYS_AHEAD} ngày tới.`;

  if (!TIMES.includes(booking.time)) errors.time = 'Bạn chọn giờ đến, từ 7:00 đến 21:00.';
  else if (booking.date === today) {
    const nowTime = hanoiTime(now).slice(11, 16);
    if (nowTime >= TIMES.at(-1)) errors.time = 'Hôm nay quán đã hết giờ nhận đặt bàn, bạn chọn ngày khác.';
    else if (booking.time <= nowTime) errors.time = 'Giờ này đã qua, bạn chọn giờ muộn hơn.';
  }

  if (!GUESTS.includes(booking.guests)) errors.guests = 'Bạn chọn số khách, từ 1 đến 8.';
  const noteIsText = !Object.hasOwn(input, 'note') || typeof input.note === 'string';
  if (!noteIsText || length(booking.note) > 300) errors.note = 'Ghi chú dài tối đa 300 ký tự.';

  return { booking, errors };
}

// ---------- Storage: one JSON object per line ----------

async function save(booking) {
  const size = await stat(STORE).then((s) => s.size, (e) => { if (e.code === 'ENOENT') return 0; throw e; });
  if (size >= MAX_STORE_BYTES) throw new Error(`${STORE} reached ${MAX_STORE_BYTES} bytes. Move old bookings out to accept new ones.`);
  // The line break comes first, so a line cut short by a power loss cannot damage the next booking.
  // flush: the visitor only sees success once the booking is really on the disk.
  await appendFile(STORE, '\n' + JSON.stringify({ at: new Date().toISOString(), ...booking }), { mode: 0o600, flush: true });
}

async function readAll() {
  let content;
  try { content = await readFile(STORE, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const bookings = [];
  let damaged = 0;
  for (const line of content.split('\n')) {
    if (!line) continue;
    try { bookings.push(JSON.parse(line)); } catch { damaged++; }
  }
  if (damaged) console.error(`Skipped ${damaged} damaged line(s) in ${STORE}.`);
  return bookings;
}

// ---------- Limit per visitor address ----------

const recent = new Map(); // address -> times of its saved bookings within the window

function visitorAddress(req) {
  const header = String(req.headers['cf-connecting-ip'] ?? '').trim();
  const address = (isIP(header) ? header : req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:(?=\d+\.)/i, '');
  if (isIP(address) !== 6) return address;
  // One home connection gets a whole /64 of IPv6 addresses, so they count as one visitor.
  const [head, tail] = address.toLowerCase().split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':') + '::/64';
}

const stillCounted = (times, now) => times.filter((t) => now - t < WINDOW_MS);

// Takes one slot right away, so simultaneous requests cannot slip past the limit. Returns null when none is left.
function takeSlot(address) {
  const now = Date.now();
  const times = stillCounted(recent.get(address) ?? [], now);
  if (times.length >= MAX_PER_ADDRESS) return null;
  recent.set(address, [...times, now]);
  return () => {
    const list = recent.get(address) ?? [];
    const i = list.indexOf(now);
    if (i >= 0) recent.set(address, list.toSpliced(i, 1));
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [address, times] of recent) if (!stillCounted(times, now).length) recent.delete(address);
}, 10 * 60 * 1000).unref();

// ---------- Owner's list ----------

// Excel runs cells that start with = + - @ as formulas, so those get a leading quote.
function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"', '""')}"`;
}

function toCsv(bookings) {
  const header = ['Nhận lúc', 'Tên khách', 'Số điện thoại', 'Ngày đến', 'Giờ đến', 'Số khách', 'Ghi chú'];
  const rows = bookings.map((b) => [
    hanoiTime(Date.parse(b.at)).slice(0, 19).replace('T', ' '),
    b.customer_name,
    // With the spaces Excel keeps it as text. Without them it becomes a number and loses the first 0.
    String(b.phone).replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3'),
    b.date, b.time, b.guests, b.note,
  ]);
  // The BOM tells Excel that the file is UTF-8, so Vietnamese accents survive.
  return '\ufeff' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const sha256 = (s) => createHash('sha256').update(s).digest();

function isOwner(req) {
  if (!ADMIN_PASSWORD) return false;
  const match = /^Basic +(\S+)$/i.exec(req.headers.authorization ?? '');
  if (!match) return false;
  const decoded = Buffer.from(match[1], 'base64').toString('utf8');
  const colon = decoded.indexOf(':');
  return colon >= 0 && timingSafeEqual(sha256(decoded.slice(colon + 1)), sha256(ADMIN_PASSWORD));
}

// ---------- HTTP ----------

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'cache-control': 'no-store', ...headers });
  res.end(body);
}
const sendJson = (res, status, data, headers) => send(res, status, JSON.stringify(data), { 'content-type': 'application/json; charset=utf-8', ...headers });
const sendText = (res, status, text, headers) => send(res, status, text, { 'content-type': 'text/plain; charset=utf-8', ...headers });
const sendGeneralError = (res, status, message, headers) => sendJson(res, status, { ok: false, errors: { _general: message } }, headers);

// Returns the JSON object that was sent, or null if it is unreadable or over 4 KB.
function readJsonObject(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
      // Moderately oversized bodies are read to the end and dropped, so the visitor still receives the answer.
      else if (size > 1024 * 1024) resolve(null);
    });
    req.on('error', () => resolve(null));
    req.on('close', () => resolve(null));
    req.on('end', () => {
      if (size > MAX_BODY) return resolve(null);
      try {
        const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
        resolve(data && typeof data === 'object' && !Array.isArray(data) ? data : null);
      } catch { resolve(null); }
    });
  });
}

async function handleBooking(req, res) {
  const input = await readJsonObject(req);
  if (!input) return sendGeneralError(res, 400, MESSAGES.unreadable, { connection: 'close' });
  const { booking, errors } = validate(input);
  if (Object.keys(errors).length) return sendJson(res, 422, { ok: false, errors });

  const giveBack = takeSlot(visitorAddress(req));
  if (!giveBack) return sendGeneralError(res, 429, MESSAGES.tooMany, { 'retry-after': String(WINDOW_MS / 1000) });
  try { await save(booking); } catch (e) { giveBack(); throw e; }
  return sendJson(res, 201, { ok: true });
}

async function handleList(req, res) {
  if (!isOwner(req)) return sendText(res, 401, 'Cần mật khẩu của chủ quán.', { 'www-authenticate': 'Basic realm="Quan Hien", charset="UTF-8"' });
  return send(res, 200, toCsv(await readAll()), { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="bookings.csv"' });
}

async function handleFile(req, res, path) {
  const notFound = () => sendText(res, 404, 'Không tìm thấy trang này.');
  let name;
  try { name = decodeURIComponent(path); } catch { return notFound(); }
  const file = join(PUBLIC, name === '/' ? 'index.html' : name);
  if (!file.startsWith(PUBLIC + sep) || name.includes('\0') || /[\\/]\./.test(name)) return notFound();
  let content;
  try { content = await readFile(file); } catch (e) {
    if (['ENOENT', 'EISDIR', 'ENOTDIR', 'ENAMETOOLONG'].includes(e.code)) return notFound();
    throw e;
  }
  // no-cache: browsers and Cloudflare ask again each time, so a new deployment shows up at once.
  const headers = { etag: `"${createHash('sha256').update(content).digest('base64url').slice(0, 22)}"`, 'cache-control': 'no-cache' };
  const known = String(req.headers['if-none-match'] ?? '').split(',').map((t) => t.trim().replace(/^W\//, ''));
  if (known.includes(headers.etag)) return send(res, 304, undefined, headers);
  return send(res, 200, content, { ...headers, 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
}

async function route(req, res) {
  const path = req.url.split('?')[0];
  const allow = path === '/api/bookings' ? ['POST'] : ['GET', 'HEAD'];
  if (!allow.includes(req.method)) return sendJson(res, 405, { ok: false }, { allow: allow.join(', ') });
  if (path === '/api/bookings') return handleBooking(req, res);
  if (path === '/admin/bookings.csv') return handleList(req, res);
  if (path === '/health') return sendJson(res, 200, { ok: true });
  return handleFile(req, res, path);
}

const server = createServer((req, res) => {
  route(req, res).catch((e) => {
    console.error(e);
    if (res.headersSent) return res.destroy();
    sendGeneralError(res, 500, MESSAGES.serverError);
  });
});
server.headersTimeout = 10_000;
server.requestTimeout = 30_000;

// Stop right here if bookings cannot be stored, instead of losing them later.
await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
await access(DATA_DIR, constants.W_OK);

server.listen(PORT, () => {
  console.log(`Website running at http://localhost:${PORT}`);
  if (!ADMIN_PASSWORD) console.log('The bookings list is locked. Set ADMIN_PASSWORD to open it.');
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // Browsers hold connections open. Give running requests a moment, then close everything.
    setTimeout(() => server.closeAllConnections(), 3000).unref();
  });
}
