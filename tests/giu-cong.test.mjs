import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { xet } from '../.claude/hooks/giu-cong.mjs';

const GOC = resolve(import.meta.dirname, '..');
const quyen = JSON.parse(readFileSync(join(GOC, '.claude/hooks/quyen.json'), 'utf8'));
const ghi = (ai, file) => xet({ tool_name: 'Write', agent_type: ai, cwd: GOC, tool_input: { file_path: join(GOC, file) } }, GOC, quyen);
const lenh = (ai, command) => xet({ tool_name: 'Bash', agent_type: ai, cwd: GOC, tool_input: { command } }, GOC, quyen);

test('mỗi agent ghi được phần của mình', () => {
  for (const [ai, f] of [['frontend', 'web/public/index.html'], ['backend', 'web/may-chu.mjs'], ['thiet-ke', 'thiet-ke/mau.html'], ['kiem-thu', 'kiem-thu/a.test.mjs'], ['ha-tang', 'web/Dockerfile'], ['cham-diem', 'cham/ghi-chu.md'], [undefined, 'yeu-cau.md']]) assert.equal(ghi(ai, 'du-an/lop-hoc/' + f), null, `${ai} ${f}`);
});
test('ghi sang phần người khác thì bị chặn', () => {
  for (const [ai, f] of [['frontend', 'web/may-chu.mjs'], ['frontend', 'giao-keo.json'], ['backend', 'web/public/trang.js'], ['backend', 'web/Dockerfile'], ['kiem-thu', 'web/may-chu.mjs'], ['cham-diem', 'web/public/index.html'], ['frontend', 'cham/ket-qua.json'], [undefined, 'web/may-chu.mjs'], ['general-purpose', 'web/may-chu.mjs']]) assert.ok(ghi(ai, 'du-an/lop-hoc/' + f), `${ai} ${f}`);
});
test('playbook đang dùng không ai sửa thẳng được, kể cả điều phối', () => {
  assert.ok(ghi('frontend', 'playbooks/frontend/form-dang-ky.md'));
  assert.ok(ghi(undefined, 'playbooks/so-cai.json'));
  assert.ok(ghi('frontend', 'playbooks/_de-xuat/../frontend/form-dang-ky.md'));
  assert.equal(ghi('frontend', 'playbooks/_de-xuat/frontend/a.md'), null);
  assert.ok(ghi('frontend', 'playbooks/_de-xuat/cham-diem/a.md'));
});
test('agent không tự duyệt được bằng lệnh', () => {
  assert.ok(lenh('cham-diem', 'node scripts/playbook.mjs duyet playbooks/_de-xuat/cham-diem/a.md'));
  assert.ok(lenh('frontend', 'npm run playbook -- duyet a.md'));
  assert.ok(lenh('frontend', 'echo x > playbooks/frontend/form-dang-ky.md'));
  assert.equal(lenh('cham-diem', 'node scripts/playbook.mjs xet playbooks/_de-xuat/frontend/a.md'), null);
  assert.equal(lenh('frontend', 'cat playbooks/frontend/form-dang-ky.md'), null);
});
test('file ngoài du-an và playbooks không bị hook này đụng tới', () => assert.equal(ghi(undefined, 'README.md'), null));

test('chạy như Claude Code gọi: chặn thì thoát mã 2 và nói lý do', () => {
  const goi = (vao) => spawnSync(process.execPath, [join(GOC, '.claude/hooks/giu-cong.mjs')], { input: vao, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: GOC } });
  const chan = goi(JSON.stringify({ tool_name: 'Edit', agent_type: 'cham-diem', cwd: GOC, tool_input: { file_path: join(GOC, 'du-an/lop-hoc/web/may-chu.mjs') } }));
  assert.equal(chan.status, 2);
  assert.match(chan.stderr, /không thuộc phần của cham-diem/);
  assert.equal(goi(JSON.stringify({ tool_name: 'Edit', agent_type: 'frontend', cwd: GOC, tool_input: { file_path: join(GOC, 'du-an/lop-hoc/web/public/a.css') } })).status, 0);
  assert.equal(goi('hỏng').status, 2);
});
