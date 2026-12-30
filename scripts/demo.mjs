// Runs the whole story in about half a minute. Uses no tokens and touches neither this repository nor any real server.
// Every change happens in a temporary copy. Screenshots and scores go to demo-output/.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { planDeploy } from './deploy.mjs';
import { judge, printCard } from './judge.mjs';
import { breakSite } from './lib/break-site.mjs';
import { findBrowser } from './lib/browser.mjs';
import { openGate } from './playbook.mjs';

if (Number(process.versions.node.split('.')[0]) < 22) { console.error(`Node 22 or newer is required. This machine has ${process.version}.`); process.exit(1); }
if (!findBrowser()) { console.error('Chrome or Edge not found. Set BROWSER_PATH to the browser executable.'); process.exit(1); }

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'demo-output');
const tmp = mkdtempSync(join(tmpdir(), 'team-demo-'));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const d of ['playbooks', 'projects']) cpSync(join(ROOT, d), join(tmp, d), { recursive: true });
cpSync(join(ROOT, 'config.example.json'), join(tmp, 'config.example.json'));
const heading = (s) => console.log(`\n${'─'.repeat(72)}\n${s}\n`);
const expect = (actual, wanted) => { if (actual !== wanted) throw new Error(`The demo went wrong: expected ${wanted}, got ${actual}`); };

try {
  const rubric = join(tmp, 'playbooks/judge/site-with-form.json');
  const gate = openGate(tmp);
  const propose = (agent, name, header, body) => {
    const f = `playbooks/_proposals/${agent}/${name}.md`;
    mkdirSync(join(tmp, 'playbooks/_proposals', agent), { recursive: true });
    writeFileSync(join(tmp, f), `---\n${Object.entries(header).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`);
    return f;
  };
  const show = (r) => { console.log(`  Verdict: ${r.verdict}`); for (const x of r.reasons) console.log('  ' + x); };
  const log = (s) => console.log('  ' + s);

  heading('1. Frontend hands in broken work. The judge opens the real website and tries it.\n   (Two bugs on purpose: one field name differs from the contract, and the table is 640 px wide.)');
  breakSite(join(tmp, 'projects/writing-class'), join(tmp, 'work/round-1'));
  let k = await judge({ web: join(tmp, 'work/round-1/web'), rubric, out: join(OUT, '1-broken') });
  printCard(k); expect(k.verdict, 'FAIL');

  heading('2. Frontend fixes the FAIL rows and hands it in again.');
  k = await judge({ web: join(tmp, 'projects/writing-class/web'), rubric, out: join(OUT, '2-fixed') });
  printCard(k); expect(k.verdict, 'PASS');

  heading('3. Frontend turns that lesson into a better playbook. The gate judges both the old and the new work again.');
  const target = 'frontend/signup-form.md';
  const body = '# Sign-up form\n\nUse when: the page has a form that sends data to the server.\n\n1. Copy field names from `contract.json` exactly.\n2. Tables use `width: 100%`, never a fixed number of pixels.\n3. Open it at 360 px before handing it in.\n';
  let r = await gate.review(propose('frontend', 'better', { target, reason: 'Round 1 used a wrong field name and the table overflowed on phones', rubric: 'site-with-form.json', old_work: 'work/round-1', new_work: 'projects/writing-class' }, body), log);
  show(r); expect(r.verdict, 'ACCEPTED');

  heading('4. Another proposal sounds good but leads to worse work. The gate must reject it.');
  r = await gate.review(propose('frontend', 'worse', { target, reason: 'Use modern camelCase field names', rubric: 'site-with-form.json', old_work: 'projects/writing-class', new_work: 'work/round-1' }, body + '4. Name fields in camelCase.\n'), log);
  show(r); expect(r.verdict, 'REJECTED');

  heading('5. The judge wants to lower its pass score from 9 to 5. It cannot decide that alone.');
  r = await gate.review(propose('judge', 'lower-the-bar', { target: 'judge/site-with-form.json', reason: 'Too much work is failing' }, '{ "name": "Website with a form that saves data", "pass_score": 5, "criteria": [] }'));
  show(r); expect(r.verdict, 'NEEDS_USER');

  heading('6. Changed your mind about the playbook from step 3? Roll it back.');
  const back = gate.rollback(target);
  console.log(`  ${target}: content of v${back.to} restored, saved as v${back.version}. The history is kept.`);

  heading('7. Infra plans the deployment. Preview only, nothing is sent.');
  cpSync(join(OUT, '2-fixed'), join(tmp, 'projects/writing-class/judging'), { recursive: true });
  const plan = planDeploy(tmp, 'writing-class');
  expect(plan.blockers.length, 0);
  plan.steps.forEach(([name], i) => console.log(`  ${i + 1}. ${name}`));
  console.log(`\n  The staging address would be https://${plan.host}`);

  heading('Done. Compare these two screenshots:\n   demo-output/1-broken/phone.png\n   demo-output/2-fixed/phone.png\n\nSee the sample website: npm run web, then open http://localhost:3000');
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
