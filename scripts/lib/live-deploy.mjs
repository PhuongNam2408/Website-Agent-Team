// Really deploys a judged website: Coolify application, then a route in the Cloudflare tunnel.
// Safe to run again: whatever already exists is reused. It only ever adds; it never deletes or overwrites other sites.
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client(base, token, name) {
  return async function call(method, path, body) {
    const r = await fetch(base + path, { method, headers: { authorization: `Bearer ${token}`, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    if (!r.ok || data?.success === false) {
      const why = data?.errors ? JSON.stringify(data.errors) : data?.message ?? String(text).slice(0, 200);
      throw Object.assign(new Error(`${name} refused ${method} ${path.split('?')[0]} (${r.status}): ${why}`), { status: r.status });
    }
    return data;
  };
}

// Puts the new rule first, because the tunnel uses the first rule that matches. Every old rule stays as it was.
export function addRoute(config, hostname) {
  const old = config?.ingress ?? [];
  const rule = { hostname, service: 'https://localhost:443', originRequest: { noTLSVerify: true } };
  const existing = old.find((r) => r.hostname === hostname);
  if (existing && (existing.service !== rule.service || existing.path)) throw new Error(`${hostname} already has a tunnel route to ${existing.service}. Not touching it.`);
  if (existing) return { config, changed: false, rule: existing };
  const rest = old.length ? old : [{ service: 'http_status:404' }];
  return { config: { ...config, ingress: [rule, ...rest] }, changed: true, rule };
}

const hostsOf = (app) => String(app.fqdn ?? '').split(',').map((u) => { try { return new URL(u.trim()).hostname; } catch { return null; } }).filter(Boolean);
const covers = (pattern, host) => pattern === host || (pattern?.startsWith('*.') && host.endsWith(pattern.slice(1)));

export async function statusOf(url) {
  try { const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000) }); await r.body?.cancel(); return r.status; } catch { return 'no answer'; }
}

export async function deployLive({ root, project, env, plan, config, tokens, log = console.log, cloudflareApi = 'https://api.cloudflare.com/client/v4', checkSite = statusOf, pause = 5000 }) {
  const { host, image, tag, port, volume, envNames, appName } = plan;
  const coolify = client(config.coolify.replace(/\/$/, '') + '/api/v1', tokens.coolify, 'Coolify');
  const cloudflare = client(cloudflareApi, tokens.cloudflare, 'Cloudflare');
  const outDir = join(root, 'deploy-output', project);
  mkdirSync(outDir, { recursive: true });

  // 1. Look before touching anything. Both services must answer before either is changed.
  log('1. Checking Coolify, Cloudflare and the websites that are already running');
  const servers = (await coolify('GET', '/servers')).filter((s) => !config.server || s.name === config.server);
  if (servers.length !== 1) throw new Error(`Expected one Coolify server, found ${servers.length}: ${servers.map((s) => s.name).join(', ')}. Set "server" in config.json.`);
  const apps = await coolify('GET', '/applications');
  let app = apps.find((a) => a.name === appName);
  if (app && app.docker_registry_image_name !== image) throw new Error(`Coolify already has an application called "${appName}" that runs ${app.docker_registry_image_name || 'something else'}. Not touching it.`);
  const clash = apps.find((a) => a !== app && hostsOf(a).includes(host));
  if (clash) throw new Error(`${host} is already used by the application "${clash.name}".`);

  const zone = (await cloudflare('GET', `/zones?name=${config.domain}`)).result[0];
  if (!zone) throw new Error(`The Cloudflare token cannot see the domain ${config.domain}.`);
  const tunnel = await findTunnel(cloudflare, zone.account.id, new URL(config.coolify).hostname);
  const tunnelTarget = `${tunnel.id}.cfargotunnel.com`;
  const records = (await cloudflare('GET', `/zones/${zone.id}/dns_records?name=${host}`)).result;
  const foreign = records.find((r) => r.content !== tunnelTarget);
  if (foreign) throw new Error(`${host} already has a ${foreign.type} record pointing to ${foreign.content}. Not touching it.`);
  log(`   Tunnel: ${tunnel.name}`);
  // Coolify does not list the address of every kind of application, so the tunnel's own routes are checked too.
  const sites = [...new Set([
    ...apps.flatMap((a) => String(a.fqdn ?? '').split(',')).map((u) => u.trim()).filter((u) => /^https?:/.test(u)),
    ...tunnel.ingress.map((r) => r.hostname).filter((h) => h && !h.includes('*')).map((h) => `https://${h}`),
  ])].filter((u) => u !== `https://${host}`);
  const wild = tunnel.ingress.map((r) => r.hostname).filter((h) => h?.includes('*'));
  if (wild.length) log(`   Not checked, because their names are unknown: websites behind ${wild.join(', ')}`);
  addRoute({ ingress: tunnel.ingress }, host); // Stops now if the address already goes somewhere else.
  const before = Object.fromEntries(await Promise.all(sites.map(async (u) => [u, await checkSite(u)])));
  for (const [u, s] of Object.entries(before)) log(`   ${u}: ${s}`);

  // Only passwords and secrets can be made up here. Anything else, such as a database address, must come from the user.
  const localName = (key) => `${project.replaceAll('-', '_').toUpperCase()}_${env === 'production' ? '' : env.toUpperCase() + '_'}${key}`;
  const keys = app ? (await coolify('GET', `/applications/${app.uuid}/envs`)).map((e) => e.key) : [];
  const unknown = envNames.filter((k) => !keys.includes(k) && !/(PASSWORD|SECRET)$/.test(k) && !process.env[localName(k)]);
  if (unknown.length) throw new Error(`Add these to .env first: ${unknown.map(localName).join(', ')}`);

  // 2. The application in Coolify.
  log('2. Preparing the application in Coolify');
  const projectName = config.coolify_project ?? 'website-agent-team';
  const folder = (await coolify('GET', '/projects')).find((p) => p.name === projectName) ?? await coolify('POST', '/projects', { name: projectName, description: 'Websites built by the agent team' });
  const detail = await coolify('GET', `/projects/${folder.uuid}`);
  if (!(detail.environments ?? []).some((e) => e.name === env)) await coolify('POST', `/projects/${folder.uuid}/environments`, { name: env });
  if (!app) {
    app = await coolify('POST', '/applications/dockerimage', { project_uuid: folder.uuid, server_uuid: servers[0].uuid, environment_name: env, name: appName, docker_registry_image_name: image, docker_registry_image_tag: tag, domains: `https://${host}`, ports_exposes: String(port), health_check_enabled: true, health_check_path: '/health', health_check_port: String(port), limits_memory: '256m', instant_deploy: false });
    log(`   Created ${appName}`);
  } else {
    await coolify('PATCH', `/applications/${app.uuid}`, { docker_registry_image_tag: tag });
    log(`   Reusing ${appName}`);
  }
  for (const key of envNames.filter((k) => !keys.includes(k))) {
    const local = localName(key);
    let value = process.env[local];
    if (!value) { value = randomBytes(12).toString('base64url'); appendFileSync(join(root, '.env'), `\n${local}=${value}\n`); }
    await coolify('POST', `/applications/${app.uuid}/envs`, { key, value, is_preview: false, is_literal: true });
    log(`   Set ${key}; its value is in .env as ${local}`);
  }
  const disks = (await coolify('GET', `/applications/${app.uuid}/storages`)).persistent_storages ?? [];
  if (!disks.some((d) => d.mount_path === volume.mount)) { await coolify('POST', `/applications/${app.uuid}/storages`, { type: 'persistent', name: volume.name, mount_path: volume.mount }); log(`   Attached a volume at ${volume.mount}`); }

  // 3. Start it and wait.
  log('3. Deploying; the server downloads the image');
  const start = (method) => coolify(method, `/deploy?uuid=${app.uuid}&force=false`);
  // Older Coolify versions only accept GET here.
  const started = await start('POST').catch((e) => { if ([404, 405].includes(e.status)) return start('GET'); throw e; });
  const id = started.deployments?.[0]?.deployment_uuid;
  if (!id) throw new Error('Coolify did not start a deployment: ' + JSON.stringify(started).slice(0, 200));
  for (let i = 0, last = ''; ; i++) {
    const { status, logs } = await coolify('GET', `/deployments/${id}`);
    if (status !== last) log(`   ${(last = status)}`);
    if (status === 'finished') break;
    if (/fail|cancel/.test(status)) { writeFileSync(join(outDir, 'deployment.log'), readLogs(logs)); throw new Error(`The deployment ended as "${status}". Log: deploy-output/${project}/deployment.log`); }
    if (i * pause > 10 * 60000) throw new Error('The deployment did not finish within 10 minutes.');
    await sleep(pause);
  }

  // 4. Only now open the address to the internet.
  log('4. Adding the address to the Cloudflare tunnel');
  const configPath = `/accounts/${zone.account.id}/cfd_tunnel/${tunnel.id}/configurations`;
  const current = (await cloudflare('GET', configPath)).result.config;
  // The update replaces the whole list, so it must start from a complete one.
  if (!current?.ingress?.length || !isDeepStrictEqual(current.ingress, tunnel.ingress)) throw new Error('The tunnel routes read now differ from the ones read at the start. Nothing was changed in the tunnel. Run this again.');
  const next = addRoute(current, host);
  if (next.changed) {
    const backup = join(outDir, `tunnel-before-${Date.now()}.json`);
    writeFileSync(backup, JSON.stringify(current, null, 2));
    await cloudflare('PUT', configPath, { config: next.config });
    const saved = (await cloudflare('GET', configPath)).result.config?.ingress ?? [];
    if (!isDeepStrictEqual(saved.slice(1), current.ingress)) { await cloudflare('PUT', configPath, { config: current }); throw new Error('The old tunnel routes did not survive the update, so the old configuration was restored.'); }
    log(`   Added ${host}; the other ${current.ingress.length} routes are unchanged`);
  } else log('   The route already exists');
  if (!records.length) { await cloudflare('POST', `/zones/${zone.id}/dns_records`, { type: 'CNAME', name: host, content: tunnelTarget, proxied: true, comment: 'Website Agent Team' }); log('   Added the DNS record'); }

  // 5. Check from the outside, including the older websites.
  log('5. Opening the real address');
  let status;
  for (let i = 0; i < 36; i++) { status = await checkSite(`https://${host}/health`); if (status === 200) break; await sleep(pause); }
  const broken = [];
  for (const [u, was] of Object.entries(before)) {
    let now = await checkSite(u);
    if (now !== was) { await sleep(pause); now = await checkSite(u); }
    if (now !== was) broken.push(`${u} was ${was}, now ${now}`);
  }
  const result = { url: `https://${host}`, status, image: `${image}:${tag}`, application: app.uuid, broken, at: new Date().toISOString() };
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  return result;
}

async function findTunnel(cloudflare, account, coolifyHost) {
  const tunnels = (await cloudflare('GET', `/accounts/${account}/cfd_tunnel?is_deleted=false&per_page=100`)).result;
  const matches = [];
  for (const t of tunnels) {
    const ingress = (await cloudflare('GET', `/accounts/${account}/cfd_tunnel/${t.id}/configurations`).catch(() => null))?.result?.config?.ingress ?? [];
    if (ingress.some((r) => covers(r.hostname, coolifyHost))) matches.push({ ...t, ingress });
  }
  const live = matches.filter((t) => t.status === 'healthy' || t.status === 'degraded');
  if (live.length !== 1) throw new Error(`Expected one running tunnel that serves ${coolifyHost}, found ${live.length}. Tunnels: ${tunnels.map((t) => `${t.name} (${t.status})`).join(', ')}`);
  return live[0];
}

function readLogs(logs) {
  try { return JSON.parse(logs).map((l) => l.output).join('\n'); } catch { return String(logs ?? ''); }
}
