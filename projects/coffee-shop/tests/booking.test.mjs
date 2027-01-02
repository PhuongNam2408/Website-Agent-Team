// The tester agent's tests for the coffee shop website. They run the real server on a free port.
// Run from the repository root: node --test projects/coffee-shop/tests/*.test.mjs
// The page tests use the Chrome or Edge on this machine and are skipped when there is none.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findBrowser, openBrowser } from '../../../scripts/lib/browser.mjs';
import { runSite } from '../../../scripts/lib/run-site.mjs';

const WEB = fileURLToPath(new URL('../web', import.meta.url));
const contract = JSON.parse(readFileSync(new URL('../contract.json', import.meta.url), 'utf8'));
const FIELDS = contract.form.fields.map((f) => f.name);
const REQUIRED = contract.form.fields.filter((f) => f.required).map((f) => f.name);
const optionsOf = (name) => contract.form.fields.find((f) => f.name === name).options;
const PASSWORD = 'test-password';
const SAMPLE_LINE = 'Trang mẫu: quán này không có thật, đặt bàn chỉ để thử.';

// ---------- Dates: always computed, always in Hanoi (UTC+7 all year) ----------

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const todayInHanoi = () => new Date(Date.now() + 7 * 60 * MINUTE).toISOString().slice(0, 10);
const instant = (date, time) => Date.parse(`${date}T${time}+07:00`);

// Two days ahead, so it stays valid when midnight passes during a test.
const good = (changes = {}) => ({ customer_name: 'Lê Thu Hà', phone: '0901 234 567', date: addDays(todayInHanoi(), 2), time: '15:00', guests: '4', note: 'Cho mình bàn ngoài hiên', ...changes });

// ---------- Helpers ----------

const folders = [];
const newFolder = () => { const d = mkdtempSync(join(tmpdir(), 'site-test-')); folders.push(d); return d; };
// Servers still running at the end belong to a test that was cut off. Left alone they would keep the run from ending.
const running = new Map();
async function start(web, options) {
  const site = await runSite(web, options);
  running.set(site, site.stop);
  return Object.assign(site, { stop: () => { const stop = running.get(site); running.delete(site); return stop?.(); } });
}
after(async () => {
  for (const site of [...running.keys()]) await site.stop();
  for (const d of folders) rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

// Each booking comes from its own address unless a test says otherwise, so the hourly limit stays out of the way.
let lastAddress = 0;
const newAddress = () => `10.1.${++lastAddress >> 8}.${lastAddress & 255}`;
async function submit(site, body, address = newAddress()) {
  const raw = typeof body === 'string' || body instanceof Uint8Array;
  const r = await fetch(site.url + '/api/bookings', {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': address }, body: raw ? body : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}

const getList = (site, password, user = 'admin') => fetch(site.url + '/admin/bookings.csv', password === undefined ? {} : { headers: { authorization: 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64') } });
function parseCsv(text) {
  const rows = [[]];
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1).push(quoted?.replaceAll('""', '"') ?? plain);
    if (end !== ',') rows.push([]);
  }
  return rows.filter((row) => row.length > 1);
}
async function bookings(site) {
  const r = await getList(site, PASSWORD);
  assert.equal(r.status, 200);
  return parseCsv((await r.text())).slice(1);
}
const findBooking = async (site, name) => (await bookings(site)).filter((row) => row[1] === name);

const isVietnamese = (s) => typeof s === 'string' && /[\u0300-\u036fđ]/i.test(s.normalize('NFD'));
async function accepted(site, body, why) {
  const r = await submit(site, body);
  assert.deepEqual(r, { status: 201, body: { ok: true } }, why);
}
async function rejected(site, body, fields, why) {
  const r = await submit(site, body);
  assert.equal(r.status, 422, why);
  assert.equal(r.body.ok, false, why);
  assert.deepEqual(Object.keys(r.body.errors).sort(), [...fields].sort(), why);
  for (const message of Object.values(r.body.errors)) assert.ok(isVietnamese(message), `not a Vietnamese message: ${message}`);
}
function generalError(r, status) {
  assert.equal(r.status, status);
  assert.equal(r.body.ok, false);
  assert.deepEqual(Object.keys(r.body.errors), ['_general']);
  assert.ok(isVietnamese(r.body.errors._general));
}

// runSite passes this process's environment to the server, so extra variables are set only while it starts.
async function runSiteWith(variables, options) {
  const old = Object.fromEntries(Object.keys(variables).map((k) => [k, process.env[k]]));
  Object.assign(process.env, variables);
  try { return await start(WEB, options); } finally {
    for (const [k, v] of Object.entries(old)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

// ---------- Form rules, on the real clock ----------

describe('booking form', () => {
  let site;
  before(async () => { site = await start(WEB, { dataDir: newFolder(), adminPassword: PASSWORD }); });
  after(() => site?.stop());

  test('a valid booking returns 201 and is in the list right away', async () => {
    const b = good({ customer_name: 'Nguyễn Thị Ánh' });
    await accepted(site, b);
    const [row, ...more] = await findBooking(site, b.customer_name);
    assert.equal(more.length, 0);
    assert.equal(row[2].replace(/\D/g, ''), '0901234567');
    assert.deepEqual(row.slice(3), [b.date, '15:00', '4', 'Cho mình bàn ngoài hiên']);
  });

  for (const field of REQUIRED) test(`an empty or missing ${field} reports an error on that field only`, async () => {
    await rejected(site, good({ [field]: '' }), [field], 'empty');
    await rejected(site, good({ [field]: '   ' }), [field], 'only spaces');
    await rejected(site, good({ [field]: undefined }), [field], 'missing');
  });
  test('the note may be empty or missing', async () => {
    await accepted(site, good({ note: '' }));
    await accepted(site, good({ note: undefined }));
  });
  test('an empty form reports every required field at once', () => rejected(site, {}, REQUIRED));
  for (const field of FIELDS) test(`a ${field} that is not a string is rejected`, async () => {
    for (const value of [4, true, null, ['4'], { a: '4' }]) await rejected(site, good({ [field]: value }), [field], JSON.stringify(value));
  });

  test('customer_name takes 2 to 80 characters', async () => {
    for (const n of [2, 80]) await accepted(site, good({ customer_name: 'ế'.repeat(n) }), `${n} characters`);
    for (const n of [1, 81]) await rejected(site, good({ customer_name: 'ế'.repeat(n) }), ['customer_name'], `${n} characters`);
    await rejected(site, good({ customer_name: '  A  ' }), ['customer_name'], 'spaces around do not count');
  });
  test('note takes at most 300 characters', async () => {
    await accepted(site, good({ note: 'ế'.repeat(300) }));
    await rejected(site, good({ note: 'ế'.repeat(301) }), ['note']);
  });
  test('phone may contain spaces, dots and hyphens', async () => {
    for (const phone of ['0901234567', '0901 234 567', '0901.234.567', '0901-234-567', ' 09 01-23.45 67 ']) await accepted(site, good({ phone }), phone);
  });
  test('phone must be 10 digits starting with 0', async () => {
    const bad = contract.form.fields.find((f) => f.name === 'phone').bad_example;
    for (const phone of [bad, '090123456', '09012345678', '1901234567', '+84901234567', '090123456a', '0901_234_567']) await rejected(site, good({ phone }), ['phone'], phone);
  });
  test('every time and guests option is accepted, anything else is not', async () => {
    for (const time of optionsOf('time')) await accepted(site, good({ time }), time);
    for (const time of ['06:00', '22:00', '15:30', '7:00', '15:00:00', 'constructor']) await rejected(site, good({ time }), ['time'], time);
    for (const guests of optionsOf('guests')) await accepted(site, good({ guests }), guests);
    for (const guests of ['0', '9', '-1', '2.5', '04', 'constructor']) await rejected(site, good({ guests }), ['guests'], guests);
  });
  test('date must be a real date written as YYYY-MM-DD', async () => {
    const [y, m, d] = good().date.split('-');
    for (const date of [`${d}/${m}/${y}`, `${y}${m}${d}`, `${y}-${m}-${d}T00:00`, `${y}-02-30`, `${y}-13-01`, `${y}-00-10`, 'today']) await rejected(site, good({ date }), ['date'], date);
  });

  test('an unreadable body gets 400 and the server keeps running', async () => {
    for (const body of ['', 'not json', '[]', 'null', '"text"', '42', '{"customer_name":', new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d])]) generalError(await submit(site, body), 400);
    assert.equal((await fetch(site.url + '/health')).status, 200);
  });
  test('the body limit is 4 KB, counted in bytes', async () => {
    const json = JSON.stringify(good());
    const padded = (bytes) => json + ' '.repeat(bytes - Buffer.byteLength(json));
    await accepted(site, padded(4096), 'exactly 4096 bytes');
    generalError(await submit(site, padded(4097)), 400);
    generalError(await submit(site, good({ note: 'ế'.repeat(1500) })), 400); // under 4096 characters, over 4096 bytes
    generalError(await submit(site, 'x'.repeat(200 * 1024)), 400);
  });
  test('bookings sent at the same moment are all saved', async () => {
    const names = Array.from({ length: 30 }, (_, i) => `Khách cùng lúc ${i}`);
    const answers = await Promise.all(names.map((customer_name) => submit(site, good({ customer_name }))));
    assert.ok(answers.every((r) => r.status === 201));
    const saved = (await bookings(site)).map((row) => row[1]);
    assert.deepEqual(names.filter((n) => !saved.includes(n)), []);
  });

  // ---------- Owner's list ----------

  test('the list only opens with the right password', async () => {
    for (const password of [undefined, '', 'wrong', PASSWORD + 'x', PASSWORD.toUpperCase()]) assert.equal((await getList(site, password)).status, 401, `password: ${password}`);
    assert.match((await getList(site)).headers.get('www-authenticate'), /^Basic /);
    assert.equal((await getList(site, PASSWORD)).status, 200);
  });
  test('the list opens in Excel with Vietnamese accents, the right columns and the first 0 of phone numbers', async () => {
    await accepted(site, good());
    const r = await getList(site, PASSWORD);
    assert.match(r.headers.get('content-type'), /^text\/csv/);
    const bytes = Buffer.from(await r.arrayBuffer());
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf', 'without this mark Excel garbles the accents');
    const [header, ...rows] = parseCsv(bytes.toString('utf8').replace(/^\ufeff/, ''));
    assert.deepEqual(header, contract.admin.columns);
    for (const row of rows) {
      assert.equal(row.length, header.length);
      assert.doesNotMatch(row[2], /^\d+$/, 'Excel turns digits only into a number and drops the first 0');
    }
  });
  test('quotes, commas and line breaks in a note stay in one cell', async () => {
    const b = good({ customer_name: 'Khách ghi chú dài', note: 'Bàn "ngoài hiên", 2 ghế\nĐến hơi trễ; cảm ơn' });
    await accepted(site, b);
    const [row] = await findBooking(site, b.customer_name);
    assert.equal(row.length, 7);
    assert.equal(row[6], b.note);
  });
  test('a CSV cell never runs as an Excel formula', async () => {
    for (const start of ['=', '+', '-', '@']) await accepted(site, good({ customer_name: `${start}1+1`, note: `  ${start}2+2` }), start);
    const cells = (await bookings(site)).flat();
    for (const start of ['=', '+', '-', '@']) for (const text of [`'${start}1+1`, `'${start}2+2`]) assert.ok(cells.includes(text), text);
    assert.deepEqual(cells.filter((c) => /^\s*[=+\-@]/.test(c)), []);
  });

  // ---------- Files ----------

  test('the page is served at / and health answers 200', async () => {
    const r = await fetch(site.url + '/');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /^text\/html/);
    assert.equal(await r.text(), readFileSync(join(WEB, 'public/index.html'), 'utf8'));
    assert.equal((await fetch(site.url + '/health')).status, 200);
  });
  test('server code and saved bookings cannot be downloaded', async () => {
    // fetch tidies ".." away before sending, so these go out through a plain request.
    const status = (path) => new Promise((resolve, reject) => request(site.url, { path }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject).end());
    for (const path of ['/server.mjs', '/../server.mjs', '/..%2fserver.mjs', '/%2e%2e/server.mjs', '/..%5cserver.mjs', '/..\\server.mjs', '/../../contract.json', '/bookings.jsonl', '/data/bookings.jsonl', '/../data/bookings.jsonl']) assert.equal(await status(path), 404, path);
  });
});

// ---------- Rules that depend on the time, on a clock the test controls ----------

describe('dates and times in Hanoi', () => {
  // Loaded into the server before its own code: Date reads the current moment from a file.
  const CLOCK = `import { readFileSync } from 'node:fs';
    const Real = Date, now = () => Number(readFileSync(process.env.TEST_CLOCK_FILE, 'utf8'));
    globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };`;
  const today = todayInHanoi();
  let site, clockFile;
  const setClock = (date, time) => writeFileSync(clockFile, String(instant(date, time)));
  before(async () => {
    clockFile = join(newFolder(), 'clock.txt');
    setClock(today, '10:30:00');
    // A server in another time zone must still count days in Hanoi.
    site = await runSiteWith({ TZ: 'America/New_York', TEST_CLOCK_FILE: clockFile, NODE_OPTIONS: '--import=data:text/javascript;base64,' + Buffer.from(CLOCK).toString('base64') }, { dataDir: newFolder(), adminPassword: PASSWORD });
  });
  after(() => site?.stop());

  test('the list shows when a booking arrived, in Hanoi time', async () => {
    setClock(today, '00:05:09'); // still yesterday in UTC
    await accepted(site, good({ customer_name: 'Khách nửa đêm', date: addDays(today, 1) }));
    assert.match((await findBooking(site, 'Khách nửa đêm'))[0][0], new RegExp(`^${today}[ T]00:05`));
  });

  const year = Number(today.slice(0, 4));
  const leapYear = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => year + n).find((y) => addDays(`${y}-02-28`, 1).endsWith('-02-29'));
  for (const [name, day] of [['today', today], ['the last day of the year', `${year}-12-31`], ['the end of January', `${year + 1}-01-31`], ['28 February of a leap year', `${leapYear}-02-28`]]) {
    test(`dates run from today to 30 days ahead, seen from ${name}`, async () => {
      for (const time of ['00:00:00', '06:30:00', '23:59:59']) { // before 07:00 in Hanoi, UTC is still on the day before
        setClock(day, time);
        const late = time === '23:59:59';
        await rejected(site, good({ date: addDays(day, -1) }), ['date'], `yesterday at ${time}`);
        if (late) await rejected(site, good({ date: day }), ['time'], `today at ${time}`);
        else await accepted(site, good({ date: day }), `today at ${time}`);
        await accepted(site, good({ date: addDays(day, 1), time: '07:00' }), `tomorrow at ${time}`);
        await accepted(site, good({ date: addDays(day, 30) }), `30 days ahead at ${time}`);
        await rejected(site, good({ date: addDays(day, 31) }), ['date'], `31 days ahead at ${time}`);
      }
    });
  }
  test('29 February is a real date only in a leap year', async () => {
    setClock(`${leapYear}-02-10`, '10:00:00');
    await accepted(site, good({ date: `${leapYear}-02-29` }));
    setClock(`${leapYear + 1}-02-10`, '10:00:00');
    await rejected(site, good({ date: `${leapYear + 1}-02-29` }), ['date']);
  });
  test('for today, the time must still be in the future', async () => {
    for (const [now, first] of [['06:59:59', '07:00'], ['07:00:00', '08:00'], ['09:59:59', '10:00'], ['10:00:00', '11:00'], ['10:30:00', '11:00'], ['20:59:59', '21:00'], ['21:00:00', null], ['23:30:00', null]]) {
      setClock(today, now);
      for (const time of optionsOf('time')) {
        if (first && time >= first) await accepted(site, good({ date: today, time }), `${time} at ${now}`);
        else await rejected(site, good({ date: today, time }), ['time'], `${time} at ${now}`);
      }
    }
  });

  test('one address can save 20 bookings per hour, then gets 429', async () => {
    const address = newAddress();
    setClock(today, '08:00:00');
    for (let i = 0; i < 25; i++) assert.equal((await submit(site, good({ phone: '1' }), address)).status, 422);
    // All at once, so a limit that only counts finished bookings would let too many through.
    const answers = await Promise.all(Array.from({ length: 25 }, () => submit(site, good({ customer_name: 'Khách đặt nhiều' }), address)));
    assert.equal(answers.filter((r) => r.status === 201).length, 20, 'rejected forms do not count, saved bookings do');
    for (const r of answers.filter((r) => r.status !== 201)) generalError(r, 429);
    assert.equal((await findBooking(site, 'Khách đặt nhiều')).length, 20);
    await accepted(site, good(), 'another address is not affected');
    setClock(today, '08:59:00');
    generalError(await submit(site, good(), address), 429);
    setClock(today, '09:01:00');
    assert.equal((await submit(site, good(), address)).status, 201, 'open again after an hour');
  });
});

// ---------- Storage and settings ----------

describe('storage and settings', () => {
  test('bookings survive a restart', async () => {
    const dataDir = newFolder();
    for (const name of ['Trước khi tắt', 'Sau khi bật lại']) {
      const site = await start(WEB, { dataDir, adminPassword: PASSWORD });
      try { await accepted(site, good({ customer_name: name })); } finally { await site.stop(); }
    }
    const site = await start(WEB, { dataDir, adminPassword: PASSWORD });
    try { assert.deepEqual((await bookings(site)).map((row) => row[1]), ['Trước khi tắt', 'Sau khi bật lại']); } finally { await site.stop(); }
  });
  test('when a booking cannot be saved the visitor gets 500, and it does not count towards the limit', async () => {
    const dataDir = newFolder(), address = newAddress();
    const site = await start(WEB, { dataDir, adminPassword: PASSWORD });
    try {
      rmSync(dataDir, { recursive: true });
      for (let i = 0; i < 21; i++) generalError(await submit(site, good(), address), 500);
      mkdirSync(dataDir);
      assert.equal((await submit(site, good(), address)).status, 201);
      assert.equal((await bookings(site)).length, 1);
    } finally { await site.stop(); }
  });
  test('the list stays locked when ADMIN_PASSWORD is missing or empty', async () => {
    for (const adminPassword of [undefined, '']) {
      const site = await start(WEB, { dataDir: newFolder(), adminPassword });
      try { for (const password of [undefined, '', 'undefined', 'admin']) assert.equal((await getList(site, password)).status, 401, `password: ${password}`); } finally { await site.stop(); }
    }
  });

  // These run a copy outside the repository: nothing is written to web/, and no npm package is within reach.
  const copyOfWeb = () => {
    const web = join(newFolder(), 'web');
    cpSync(WEB, web, { recursive: true, filter: (from) => !/^(data|node_modules)([\\/]|$)/.test(relative(WEB, from)) });
    return web;
  };
  test('DATA_DIR defaults to web/data', async () => {
    const web = copyOfWeb();
    const site = await start(web, { dataDir: undefined, adminPassword: PASSWORD });
    try {
      await accepted(site, good());
      // Proves the location without naming the file: moving the folder away empties the list.
      assert.equal((await bookings(site)).length, 1);
      rmSync(join(web, 'data'), { recursive: true });
      assert.equal((await bookings(site)).length, 0);
    } finally { await site.stop(); }
  });
  test('PORT defaults to 3000', async (t) => {
    const free = await new Promise((r) => { const s = createServer().once('error', () => r(false)).listen(3000, () => s.close(() => r(true))); });
    if (!free) return t.skip('something else is using port 3000');
    const { PORT, ...env } = process.env;
    const child = spawn(process.execPath, [join(copyOfWeb(), 'server.mjs')], { env: { ...env, DATA_DIR: newFolder() }, stdio: 'ignore' });
    try {
      let status;
      for (let i = 0; i < 100 && !status && child.exitCode === null; i++) {
        status = await fetch('http://127.0.0.1:3000/health').then((r) => r.status, () => new Promise((r) => setTimeout(r, 100)));
      }
      assert.equal(status, 200);
    } finally {
      const exited = new Promise((r) => child.once('exit', r));
      if (child.exitCode === null && child.kill()) await exited;
    }
  });
});

// ---------- The page, in a real browser ----------

// The time limit turns a browser that died into a failure instead of a run that never ends.
describe('the page in a browser', { timeout: 90_000, skip: findBrowser() ? false : 'needs Chrome or Edge, or BROWSER_PATH' }, () => {
  let site, browser;
  before(async () => { site = await start(WEB, { dataDir: newFolder(), adminPassword: PASSWORD }); browser = await openBrowser(); });
  after(async () => { await browser?.close(); await site?.stop(); });

  const SHOWN = `((e)=>!!e&&e.getClientRects().length>0)`;
  const SUCCESS = `${SHOWN}(document.querySelector('[data-result="success"]'))`;
  const errorText = (page, id) => page.evaluate(`(()=>{const e=document.getElementById('error-${id}');return ${SHOWN}(e)?e.textContent.trim():''})()`);
  let visit = 0;
  async function open(at = site, page) {
    page ??= await browser.newPage();
    await page.setViewport(360, 740);
    await page.goto(`${at.url}/?visit=${++visit}`);
    // goto can return a moment too early. The page's own script sets the date limit, so then it is ready.
    assert.ok(await page.waitFor(`location.search==='?visit=${visit}'&&document.querySelector('[name=date]')?.min`, 15000), 'the page and its script loaded');
    return page;
  }
  async function fill(page, b) {
    for (const name of ['customer_name', 'phone', 'note']) await page.type(`[name="${name}"]`, b[name]);
    for (const name of ['date', 'time', 'guests']) await page.evaluate(`(()=>{const e=document.querySelector('[name="${name}"]');e.value=${JSON.stringify(b[name])};for(const t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}))})()`);
  }
  const press = (page) => page.click('form [type=submit]');

  test('the form matches the contract', async () => {
    const page = await open();
    const found = await page.evaluate(`[...document.querySelectorAll('form [name]')].map(e=>({name:e.name,label:e.labels[0]?.textContent??'',required:e.required,type:e.type,options:[...(e.options??[])].map(o=>o.value).filter(Boolean),error:!!document.getElementById('error-'+e.name)?.classList.contains('error')}))`);
    assert.deepEqual(found.map((f) => f.name), FIELDS);
    for (const [i, rule] of contract.form.fields.entries()) {
      assert.ok(found[i].label.startsWith(rule.label), `label of ${rule.name}: ${found[i].label}`);
      assert.equal(found[i].required, rule.required, rule.name);
      if (rule.type) assert.equal(found[i].type, rule.type);
      if (rule.options) assert.deepEqual(found[i].options, rule.options);
      assert.ok(found[i].error, `class="error" id="error-${rule.name}"`);
    }
    assert.ok(await page.evaluate(`!!document.getElementById('error-general')?.classList.contains('error')`));
    assert.equal(await page.evaluate(SUCCESS), false);
    assert.deepEqual(page.errors, []);
  });
  test('the line saying the shop is not real is first on the page and right above the form', async () => {
    const page = await open();
    const line = JSON.stringify(SAMPLE_LINE);
    assert.ok(await page.evaluate(`document.body.innerText.trim().startsWith(${line})`));
    assert.ok(await page.evaluate(`document.querySelector('form').previousElementSibling.innerText.trim()===${line}`));
  });
  test('a visitor books a table on a 360 px phone and the owner sees it right away', async () => {
    const page = await open();
    await fill(page, good({ customer_name: 'Khách dùng điện thoại' }));
    await press(page);
    assert.ok(await page.waitFor(SUCCESS), 'the page confirms the booking');
    assert.equal((await findBooking(site, 'Khách dùng điện thoại')).length, 1);
    assert.ok(await page.waitFor(`(()=>{const r=document.querySelector('.panel .sample').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()`), 'the sample-site line stays on screen');
    assert.deepEqual(page.errors, []);
  });
  test('an empty form shows an error on each required field and saves nothing', async () => {
    const page = await open();
    const before = (await bookings(site)).length;
    await press(page);
    assert.ok(await page.waitFor(`document.getElementById('error-guests').textContent`));
    for (const name of FIELDS) assert.equal(Boolean(await errorText(page, name)), REQUIRED.includes(name), name);
    assert.equal(await page.evaluate(SUCCESS), false);
    assert.equal((await bookings(site)).length, before);
  });
  test('success stays hidden until the server answers, and server errors land on their fields', async () => {
    const page = await open();
    // The test plays the server here, to control when and what it answers.
    await page.evaluate(`window.fetch=()=>new Promise(r=>{window.answer=(status,body)=>{window.answer=null;r(new Response(body,{status}))}});0`);
    const answer = async (status, body) => {
      await press(page);
      assert.ok(await page.waitFor('!!window.answer'), 'the form was sent');
      assert.equal(await page.evaluate(SUCCESS), false, 'nothing is confirmed while waiting');
      await page.evaluate(`window.answer(${status},${JSON.stringify(body)})`);
    };
    await fill(page, good());
    await answer(422, JSON.stringify({ ok: false, errors: Object.fromEntries(FIELDS.map((n) => [n, `Lỗi ở ${n}`])) }));
    assert.ok(await page.waitFor(`document.getElementById('error-note').textContent`));
    for (const name of FIELDS) assert.equal(await errorText(page, name), `Lỗi ở ${name}`);
    for (const status of [400, 429, 500]) {
      await answer(status, JSON.stringify({ ok: false, errors: { _general: `Lỗi ${status}` } }));
      assert.ok(await page.waitFor(`document.getElementById('error-general').textContent==='Lỗi ${status}'`), `message of ${status}`);
    }
    await answer(502, '<html>Bad gateway</html>');
    assert.ok(await page.waitFor(`/^(?!Lỗi \\d)./.test(document.getElementById('error-general').textContent)`), 'an answer that is not JSON still gives a message');
    assert.ok(isVietnamese(await errorText(page, 'general')));
    assert.equal(await page.evaluate(SUCCESS), false);
    await answer(201, '{"ok":true}');
    assert.ok(await page.waitFor(SUCCESS));
  });
  test('a network problem shows in error-general and keeps what was typed', async () => {
    const offline = await start(WEB, { dataDir: newFolder(), adminPassword: PASSWORD });
    let page;
    try { page = await open(offline); await fill(page, good()); } finally { await offline.stop(); }
    await press(page);
    assert.ok(await page.waitFor(`document.getElementById('error-general').textContent`, 10000));
    assert.ok(isVietnamese(await errorText(page, 'general')));
    assert.equal(await page.evaluate(SUCCESS), false);
    assert.equal(await page.evaluate(`document.querySelector('[name=customer_name]').value`), 'Lê Thu Hà');
  });
  test('a long name without spaces does not make the confirmation wider than the phone', async () => {
    const page = await open();
    await fill(page, good({ customer_name: 'a'.repeat(80) }));
    await press(page);
    assert.ok(await page.waitFor(SUCCESS));
    assert.equal(await page.evaluate('document.documentElement.scrollWidth'), 360);
  });
  test('the sample-site line stays on screen when a booking is sent while the page is still scrolling', async (t) => {
    // Own server: 18 bookings from this machine stay under the limit of 20 per hour.
    const own = await start(WEB, { dataDir: newFolder(), adminPassword: PASSWORD });
    try {
      const hidden = [];
      let page; // one tab for all rounds, because every open tab costs memory
      // Moving to another field scrolls the page smoothly. The bug only showed when the booking was confirmed
      // about 60 to 210 ms into that scroll, so each round sends it 10 ms later instead of relying on luck.
      for (let delay = 60; delay <= 230; delay += 10) {
        page = await open(own, page);
        if (await page.evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`)) return t.skip('this machine has animations turned off, so nothing scrolls smoothly');
        await fill(page, good({ customer_name: 'a'.repeat(80) }));
        await page.evaluate(`new Promise((r)=>{
          document.activeElement.blur();
          document.querySelector('.panel .sample').scrollIntoView({block:'center',behavior:'instant'});
          requestAnimationFrame(()=>requestAnimationFrame(()=>{
            document.querySelector('[name=note]').focus();
            setTimeout(()=>{document.querySelector('form [type=submit]').click();r()},${delay});
          }));
        })`);
        assert.ok(await page.waitFor(SUCCESS), `booked after ${delay} ms`);
        await new Promise((r) => setTimeout(r, 700)); // let every scroll finish
        const { top, bottom, height } = await page.evaluate(`(()=>{const r=document.querySelector('.panel .sample').getBoundingClientRect();return{top:r.top,bottom:r.bottom,height:innerHeight}})()`);
        if (top < 0 || bottom > height) hidden.push(`sent after ${delay} ms: line at ${Math.round(top)} to ${Math.round(bottom)} px of ${height}`);
      }
      assert.deepEqual(hidden, []);
    } finally { await own.stop(); }
  });
});
