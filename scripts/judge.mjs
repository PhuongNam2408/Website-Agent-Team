// The judge agent calls this. It opens the website in a real browser, scores it against a rubric, and saves screenshots as evidence.
//   node scripts/judge.mjs --web <web dir> --rubric <rubric.json> --out <output dir> [--contract <file>]
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openBrowser } from './lib/browser.mjs';
import { hashDir } from './lib/hash-dir.mjs';
import { runSite } from './lib/run-site.mjs';
import { CHECKS } from './lib/web-checks.mjs';

export async function judge({ web, rubric, out, contract }) {
  const rubricText = readFileSync(rubric, 'utf8').replaceAll('\r\n', '\n');
  const r = JSON.parse(rubricText);
  const contractFile = contract ?? join(dirname(resolve(web)), 'contract.json');
  if (!existsSync(contractFile)) throw new Error(`No contract at ${contractFile}`);
  const unknown = r.criteria.filter((x) => !CHECKS[x.id]).map((x) => x.id);
  if (unknown.length) throw new Error(`The rubric uses checks that do not exist: ${unknown.join(', ')}`);

  mkdirSync(out, { recursive: true });
  const dataDir = mkdtempSync(join(tmpdir(), 'judge-data-'));
  const adminPassword = randomBytes(12).toString('hex');
  const c = { out, adminPassword, contract: JSON.parse(readFileSync(contractFile, 'utf8')), runId: randomBytes(3).toString('hex'), site: null };
  const start = async () => { c.site = await runSite(resolve(web), { dataDir, adminPassword }); };
  c.restart = async () => { await c.site.stop(); await start(); };

  let browser = null, startError = null;
  const results = [];
  try {
    try { await start(); browser = await openBrowser(); } catch (e) { startError = e; }
    c.open = async (width = 1200) => {
      if (!browser) throw Object.assign(new Error(startError.message), { blocked: true });
      const p = await browser.newPage();
      await p.setViewport(width);
      await p.goto(c.site.url);
      return p;
    };
    if (browser) await (await c.open()).screenshot(join(out, 'desktop.png'), true);
    for (const item of r.criteria) {
      let result;
      if (!c.site) result = { status: 'BLOCKED', reason: startError.message.split('\n')[0] };
      else try {
        const { ok, ...rest } = await CHECKS[item.id](c, item);
        result = { status: ok ? 'PASS' : 'FAIL', ...rest };
      } catch (e) {
        const line = e.message.split('\n')[0];
        result = e.blocked ? { status: 'BLOCKED', reason: line } : { status: 'FAIL', reason: `The check itself failed: ${line}` };
      }
      results.push({ id: item.id, name: item.name, points: item.points, required: item.required, ...result });
    }
  } finally {
    await browser?.close();
    await c.site?.stop();
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  const total = results.reduce((s, x) => s + x.points, 0);
  const earned = results.reduce((s, x) => s + (x.status === 'PASS' ? x.points : 0), 0);
  const score = Math.round((earned / total) * 100) / 10;
  const failed = results.some((x) => x.required && x.status === 'FAIL');
  const stuck = results.some((x) => x.required && x.status === 'BLOCKED');
  // FAIL wins over BLOCKED: once a real bug is seen, send the work back instead of waiting.
  const verdict = failed ? 'FAIL' : stuck ? 'BLOCKED' : score >= r.pass_score ? 'PASS' : 'FAIL';
  const card = { verdict, score, pass_score: r.pass_score, rubric: r.name, rubric_hash: createHash('sha256').update(rubricText).digest('hex').slice(0, 12), web_hash: hashDir(web), at: new Date().toISOString(), criteria: results };
  writeFileSync(join(out, 'scorecard.json'), JSON.stringify(card, null, 2) + '\n');
  writeFileSync(join(out, 'scorecard.md'), toMarkdown(card));
  return card;
}

const toMarkdown = (k) => `# ${k.verdict}: ${k.score}/10

Rubric: ${k.rubric}. Needs ${k.pass_score} points and every required item.

| Result | Criterion | Points | Evidence |
| --- | --- | --- | --- |
${k.criteria.map((x) => `| ${x.status} | ${x.name}${x.required ? '' : ' (optional)'} | ${x.status === 'PASS' ? x.points : 0}/${x.points} | ${x.reason.replaceAll('|', '\\|')}${x.image ? ` [screenshot](${x.image})` : ''} |`).join('\n')}
`;

export function printCard(k, log = console.log) {
  for (const x of k.criteria) log(`  ${x.status.padEnd(7)} ${x.name}\n          ${x.reason}`);
  log(`\n  ${k.verdict}  ${k.score}/10 (needs ${k.pass_score} and every required item)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values: v } = parseArgs({ options: { web: { type: 'string' }, rubric: { type: 'string' }, out: { type: 'string' }, contract: { type: 'string' } } });
  if (!v.web || !v.rubric || !v.out) { console.error('Required: --web <dir> --rubric <json file> --out <dir>'); process.exit(64); }
  const k = await judge(v);
  printCard(k);
  console.log(`  Evidence: ${v.out}`);
  process.exit({ PASS: 0, FAIL: 1, BLOCKED: 2 }[k.verdict]);
}
