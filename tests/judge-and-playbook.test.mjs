import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { planDeploy } from '../scripts/deploy.mjs';
import { judge } from '../scripts/judge.mjs';
import { resolveExample } from '../scripts/lib/web-checks.mjs';
import { breakSite } from '../scripts/lib/break-site.mjs';
import { openGate } from '../scripts/playbook.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const tmp = mkdtempSync(join(tmpdir(), 'team-test-'));
after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
for (const d of ['playbooks', 'projects']) cpSync(join(ROOT, d), join(tmp, d), { recursive: true });
cpSync(join(ROOT, 'config.example.json'), join(tmp, 'config.example.json'));
breakSite(join(tmp, 'projects/writing-class'), join(tmp, 'work/broken'));
const RUBRIC = join(tmp, 'playbooks/judge/site-with-form.json');
const GOOD = 'projects/writing-class', BROKEN = 'work/broken';
const gate = openGate(tmp);
const propose = (agent, header, body) => {
  mkdirSync(join(tmp, 'playbooks/_proposals', agent), { recursive: true });
  const f = `playbooks/_proposals/${agent}/try.md`;
  writeFileSync(join(tmp, f), `---\n${Object.entries(header).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`);
  return f;
};
const BODY = '# Form\n\nUse when: testing.\n';
const target = 'frontend/signup-form.md';
const active = () => readFileSync(join(tmp, 'playbooks', target), 'utf8');
const proposal = (old_work, new_work) => propose('frontend', { target, reason: 'x', rubric: 'site-with-form.json', old_work, new_work }, BODY);

test('date examples are relative to today and roll over months', () => {
  assert.equal(resolveExample('today+2', new Date(2026, 11, 30)), '2027-01-01');
  assert.equal(resolveExample('0901 234 567'), '0901 234 567');
});
test('a good website gets PASS, with screenshots', async () => {
  const k = await judge({ web: join(tmp, GOOD, 'web'), rubric: RUBRIC, out: join(tmp, 'out/good') });
  assert.equal(k.verdict, 'PASS', JSON.stringify(k.criteria.filter((x) => x.status !== 'PASS')));
  assert.ok(existsSync(join(tmp, 'out/good/phone.png')));
});
test('a deliberately broken website FAILs in the right places', async () => {
  const k = await judge({ web: join(tmp, BROKEN, 'web'), rubric: RUBRIC, out: join(tmp, 'out/broken') });
  assert.equal(k.verdict, 'FAIL');
  const by = Object.fromEntries(k.criteria.map((x) => [x.id, x.status]));
  assert.deepEqual([by['matches-contract'], by['submit-form'], by['fits-phone'], by['keeps-data'], by['home-returns-200']], ['FAIL', 'FAIL', 'FAIL', 'BLOCKED', 'PASS']);
});
test('without a browser the verdict is BLOCKED, not PASS', async () => {
  const before = process.env.BROWSER_PATH;
  process.env.BROWSER_PATH = process.execPath; // a real file, but not a browser
  try { assert.equal((await judge({ web: join(tmp, GOOD, 'web'), rubric: RUBRIC, out: join(tmp, 'out/none') })).verdict, 'BLOCKED'); }
  finally { if (before === undefined) delete process.env.BROWSER_PATH; else process.env.BROWSER_PATH = before; }
});
test('worse is rejected, better is accepted, and rollback restores the original', async () => {
  const original = active();
  assert.equal((await gate.review(proposal(GOOD, BROKEN))).verdict, 'REJECTED');
  assert.equal(active(), original);
  assert.equal((await gate.review(proposal(BROKEN, GOOD))).verdict, 'ACCEPTED');
  assert.equal(active(), BODY);
  gate.rollback(target);
  assert.equal(active(), original);
  assert.deepEqual(gate.verify(), []);
});
test('an equal score changes nothing', async () => {
  assert.equal((await gate.review(proposal(GOOD, GOOD))).verdict, 'REJECTED');
});
test("the judge's own playbooks always wait for the user", async () => {
  const f = propose('judge', { target: 'judge/site-with-form.json', reason: 'lower the bar' }, readFileSync(RUBRIC, 'utf8').replace('"pass_score": 9', '"pass_score": 2'));
  assert.equal((await gate.review(f)).verdict, 'NEEDS_USER');
  assert.equal(JSON.parse(readFileSync(RUBRIC, 'utf8')).pass_score, 9);
});
test('proposals with a secret, the wrong owner or a path escape are rejected', async () => {
  assert.match((await gate.review(propose('infra', { target: 'infra/a.md', reason: 'x' }, BODY + 'ghp_' + 'a'.repeat(36)))).reasons[0], /secret/);
  assert.match((await gate.review(propose('frontend', { target: 'judge/how-to-judge.md', reason: 'x' }, BODY))).reasons[0], /may not change/);
  assert.equal((await gate.review(propose('frontend', { target: 'frontend/../../x.md', reason: 'x' }, BODY))).verdict, 'REJECTED');
  await assert.rejects(gate.review('playbooks/frontend/signup-form.md'), /_proposals/);
});
test('a playbook edited behind the gate is detected', () => {
  writeFileSync(join(tmp, 'playbooks/backend/save-submissions.md'), 'sneaky edit');
  assert.equal(gate.verify().length, 1);
});
test('only the exact code that passed can be deployed', async () => {
  await judge({ web: join(tmp, GOOD, 'web'), rubric: RUBRIC, out: join(tmp, GOOD, 'judging') });
  assert.deepEqual(planDeploy(tmp, 'writing-class').blockers, []);
  writeFileSync(join(tmp, GOOD, 'web/public/extra.css'), 'a{}');
  assert.match(planDeploy(tmp, 'writing-class').blockers[0], /changed after it was judged/);
});
