// Plans a deployment to Coolify. The demo only PREVIEWS it and sends nothing to any server.
//   node scripts/deploy.mjs --project writing-class [--env staging|production]
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { hashDir } from './lib/hash-dir.mjs';

export function planDeploy(root, project, env = 'staging') {
  if (!/^[a-z0-9-]+$/.test(project)) throw new Error('A project name may only use lowercase letters, digits and hyphens.');
  const dir = join(root, 'projects', project);
  const d = JSON.parse(readFileSync(join(dir, 'deploy.json'), 'utf8'));
  const configFile = ['config.json', 'config.example.json'].map((f) => join(root, f)).find((f) => existsSync(f));
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const image = `${config.image_registry}/${d.name}`;
  const blockers = [];
  const cardFile = join(dir, 'judging', 'scorecard.json');
  if (!existsSync(cardFile)) blockers.push('The website has not been judged.');
  else {
    const k = JSON.parse(readFileSync(cardFile, 'utf8'));
    if (k.verdict !== 'PASS') blockers.push(`The latest verdict is ${k.verdict}.`);
    else if (k.web_hash !== hashDir(join(dir, 'web'))) blockers.push('The code changed after it was judged. Judge it again first.');
  }
  const exposed = readFileSync(join(dir, 'web', 'Dockerfile'), 'utf8').match(/^EXPOSE (\d+)/m)?.[1];
  if (Number(exposed) !== d.port) blockers.push(`The Dockerfile exposes port ${exposed}, but deploy.json says ${d.port}.`);
  const sub = d.subdomain[env];
  if (!sub) blockers.push(`There is no subdomain for "${env}".`);
  const host = `${sub}.${config.domain}`;
  return {
    blockers, host, usingExample: configFile.endsWith('config.example.json'),
    steps: [
      ['Check that the server has enough RAM and disk left', null],
      ['GitHub Actions builds an ARM64 image and pushes it to the registry', { image: `${image}:${env}` }],
      ['Create the application in Coolify', { call: 'POST /api/v1/applications/dockerimage', body: { name: `${d.name}-${env}`, environment_name: env, docker_registry_image_name: image, docker_registry_image_tag: env, domains: `https://${host}`, ports_exposes: String(d.port), instant_deploy: false } }],
      ['Attach a volume so data survives redeployments', { name: `${d.volume.name}-${env}`, mount: d.volume.mount }],
      ['Set environment variables; you type the values in Coolify', { names: d.env }],
      ['Deploy and wait until it reports healthy', null],
      ['Open the real address, and re-open the older websites', { url: `https://${host}` }],
    ],
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values: v } = parseArgs({ options: { project: { type: 'string' }, env: { type: 'string', default: 'staging' }, live: { type: 'boolean' } } });
  if (!v.project) { console.error('Required: --project <name>'); process.exit(64); }
  const plan = planDeploy(process.cwd(), v.project, v.env);
  if (plan.blockers.length) { console.log('NOT ready to deploy:'); for (const b of plan.blockers) console.log('  ' + b); process.exit(1); }
  console.log(`PREVIEW, nothing was sent. The website would be at https://${plan.host}\n`);
  if (plan.usingExample) console.log('Using the example config. Copy config.example.json to config.json to see your real domain.\n');
  plan.steps.forEach(([name, detail], i) => { console.log(`  ${i + 1}. ${name}`); if (detail) console.log('     ' + JSON.stringify(detail)); });
  if (v.live) { console.error('\nThe demo is not connected to a real Coolify, so --live does nothing.'); process.exit(1); }
}
