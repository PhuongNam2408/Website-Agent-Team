import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { check } from '../.claude/hooks/guard.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const ownership = JSON.parse(readFileSync(join(ROOT, '.claude/hooks/ownership.json'), 'utf8'));
const write = (who, file) => check({ tool_name: 'Write', agent_type: who, cwd: ROOT, tool_input: { file_path: join(ROOT, file) } }, ROOT, ownership);
const run = (who, command) => check({ tool_name: 'Bash', agent_type: who, cwd: ROOT, tool_input: { command } }, ROOT, ownership);
const P = 'projects/writing-class/';

test('every agent can write its own part', () => {
  for (const [who, f] of [['frontend', 'web/public/index.html'], ['backend', 'web/server.mjs'], ['designer', 'design/mockup.html'], ['tester', 'tests/a.test.mjs'], ['infra', 'web/Dockerfile'], ['judge', 'judging/notes.md'], [undefined, 'brief.md']]) assert.equal(write(who, P + f), null, `${who} ${f}`);
});
test("writing someone else's part is blocked", () => {
  for (const [who, f] of [['frontend', 'web/server.mjs'], ['frontend', 'contract.json'], ['backend', 'web/public/app.js'], ['backend', 'web/Dockerfile'], ['tester', 'web/server.mjs'], ['judge', 'web/public/index.html'], ['frontend', 'judging/scorecard.json'], [undefined, 'web/server.mjs'], ['general-purpose', 'web/server.mjs']]) assert.ok(write(who, P + f), `${who} ${f}`);
});
test('nobody edits an active playbook directly, not even the coordinator', () => {
  assert.ok(write('frontend', 'playbooks/frontend/signup-form.md'));
  assert.ok(write(undefined, 'playbooks/ledger.json'));
  assert.ok(write('frontend', 'playbooks/_proposals/../frontend/signup-form.md'));
  assert.equal(write('frontend', 'playbooks/_proposals/frontend/a.md'), null);
  assert.ok(write('frontend', 'playbooks/_proposals/judge/a.md'));
});
test('agents cannot approve their own proposals from the shell', () => {
  assert.ok(run('judge', 'node scripts/playbook.mjs approve playbooks/_proposals/judge/a.md'));
  assert.ok(run('frontend', 'npm run playbook -- approve a.md'));
  assert.ok(run('frontend', 'echo x > playbooks/frontend/signup-form.md'));
  assert.equal(run('judge', 'node scripts/playbook.mjs review playbooks/_proposals/frontend/a.md'), null);
  assert.equal(run('frontend', 'cat playbooks/frontend/signup-form.md'), null);
});
test('files outside projects/ and playbooks/ are left alone', () => assert.equal(write(undefined, 'README.md'), null));

test('called the way Claude Code calls it: a block exits with code 2 and a reason', () => {
  const call = (input) => spawnSync(process.execPath, [join(ROOT, '.claude/hooks/guard.mjs')], { input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT } });
  const blocked = call(JSON.stringify({ tool_name: 'Edit', agent_type: 'judge', cwd: ROOT, tool_input: { file_path: join(ROOT, P, 'web/server.mjs') } }));
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /not part of judge's work/);
  assert.equal(call(JSON.stringify({ tool_name: 'Edit', agent_type: 'frontend', cwd: ROOT, tool_input: { file_path: join(ROOT, P, 'web/public/a.css') } })).status, 0);
  assert.equal(call('garbage').status, 2);
});
