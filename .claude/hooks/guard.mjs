// PreToolUse hook: stops an agent from writing outside its own part, and stops everyone from editing active playbooks directly.
// It only watches projects/ and playbooks/. Everything else follows Claude Code's normal permissions.
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

const matches = (pattern, path) => new RegExp('^' + pattern.split('**').map((p) => p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$').test(path);

// Returns the reason to block, or null to allow.
export function check(input, root, ownership) {
  const who = input.agent_type ? String(input.agent_type).split(':').pop() : 'coordinator';
  const args = input.tool_input ?? {};

  if (input.tool_name === 'Bash' || input.tool_name === 'PowerShell') {
    const command = String(args.command ?? '');
    if (input.agent_type && /playbook(\.mjs)?\s+(--\s+)?(approve|reject|rollback|register-initial)\b/.test(command)) return `This command needs the user's approval. ${who}: report it to the coordinator instead.`;
    if (input.agent_type && who !== 'infra' && /deploy\.mjs\b.*--live\b/.test(command)) return 'Only the infra agent may deploy.';
    // A regex cannot catch every way to write a file. "playbook verify" finds whatever slips through.
    if (/playbooks[\\/](?!_proposals)/.test(command) && /(>|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\brm\b|\bdel\b|Set-Content|Out-File|Copy-Item|Move-Item|Remove-Item|writeFile)/.test(command)) return 'Active playbooks cannot be changed from the shell. Write a proposal in playbooks/_proposals/<agent>/ and run the review gate.';
    return null;
  }

  const file = args.file_path ?? args.notebook_path;
  if (!file) return null;
  const path = relative(root, isAbsolute(file) ? file : resolve(input.cwd ?? root, file)).split(sep).join('/');

  if (path.startsWith('playbooks/')) {
    if (path.startsWith(`playbooks/_proposals/${who}/`)) return null;
    return `Active playbooks cannot be edited directly. ${who}: write a proposal in playbooks/_proposals/${who}/ and it will be reviewed.`;
  }
  if (path.startsWith('projects/')) {
    const mine = ownership[who];
    if (!mine) return `${who} has no part in projects/.`;
    // The Dockerfile sits inside web/ but belongs to infra.
    const owner = Object.entries(ownership).find(([name, list]) => name !== who && Array.isArray(list) && list.some((p) => !p.includes('*/web/*') && matches(p, path)));
    if (owner || !mine.some((p) => matches(p, path))) return `${path} is not part of ${who}'s work${owner ? `; it belongs to ${owner[0]}` : ''}. ${who} may write: ${mine.join(', ')}. Report to the coordinator if this file needs to change.`;
  }
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    const reason = check(JSON.parse(text), process.env.CLAUDE_PROJECT_DIR ?? resolve(HERE, '../..'), JSON.parse(readFileSync(join(HERE, 'ownership.json'), 'utf8')));
    if (reason) { process.stderr.write(reason + '\n'); process.exit(2); }
  } catch (e) {
    process.stderr.write('The guard hook failed, so it blocked this action to be safe: ' + e.message + '\n');
    process.exit(2);
  }
}
