// The tester agent's tests for the writing class website. Runs the real server on a free port.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runSite } from '../../../scripts/lib/run-site.mjs';

const WEB = fileURLToPath(new URL('../web', import.meta.url));
const good = { student_name: 'Bao Tran', grade: '10', parent_phone: '0912 345 678', session: 'sunday-morning' };
let site, dataDir;
before(async () => { dataDir = mkdtempSync(join(tmpdir(), 'site-test-')); site = await runSite(WEB, { dataDir, adminPassword: 'test-password' }); });
after(async () => { await site.stop(); rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });

const submit = (body) => fetch(site.url + '/api/signups', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const list = (password) => fetch(site.url + '/admin/signups.csv', password ? { headers: { authorization: 'Basic ' + Buffer.from('admin:' + password).toString('base64') } } : {});

test('valid data is saved, with spaces removed from the phone number', async () => {
  assert.equal((await submit(good)).status, 201);
  assert.match(await (await list('test-password')).text(), /"Bao Tran","10","0912345678","Sunday morning"/);
});
for (const field of Object.keys(good)) test(`an empty ${field} reports an error on that field`, async () => {
  const r = await submit({ ...good, [field]: '' });
  assert.equal(r.status, 422);
  assert.deepEqual(Object.keys((await r.json()).errors), [field]);
});
test('a bad phone number and unknown options are rejected', async () => {
  assert.equal((await submit({ ...good, parent_phone: '12345' })).status, 422);
  assert.equal((await submit({ ...good, session: 'constructor' })).status, 422);
});
test('a CSV cell never runs as an Excel formula', async () => {
  assert.equal((await submit({ ...good, student_name: '=1+1' })).status, 201);
  assert.ok((await (await list('test-password')).text()).includes(`"'=1+1"`));
});
test('broken or oversized bodies do not crash the server', async () => {
  assert.equal((await submit('not json')).status, 400);
  assert.equal((await submit({ ...good, student_name: 'a'.repeat(9000) })).status, 400);
  assert.equal((await fetch(site.url + '/health')).status, 200);
});
test('the list only opens with the right password', async () => {
  assert.equal((await list()).status, 401);
  assert.equal((await list('wrong')).status, 401);
});
test('files outside public cannot be read', async () => {
  assert.equal((await fetch(site.url + '/..%2fserver.mjs')).status, 404);
});
