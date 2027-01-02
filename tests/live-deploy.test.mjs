// Runs the real deployment code against a fake Coolify and a fake Cloudflare.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { addRoute, deployLive } from '../scripts/lib/live-deploy.mjs';

const OLD_ROUTES = [{ hostname: 'coolify.old.test', service: 'http://localhost:8000' }, { hostname: 'old.test', service: 'https://localhost:443', originRequest: { noTLSVerify: true } }, { service: 'http_status:404' }];
let world;
beforeEach(() => { world = { apps: [{ uuid: 'a0', name: 'old', fqdn: 'https://old.test' }], projects: [], envs: [], disks: [], dns: [], routes: structuredClone(OLD_ROUTES), deployment: 'finished', calls: [], getOnlyDeploy: false, dropRoute: false, emptyFrom: 0, reads: 0 }; });

const server = createServer(async (req, res) => {
  let text = ''; for await (const c of req) text += c;
  const body = text ? JSON.parse(text) : null;
  const { pathname: p, searchParams: q } = new URL(req.url, 'http://x');
  const call = `${req.method} ${p}`;
  world.calls.push(call);
  const json = (o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.headers.authorization !== (p.startsWith('/api/v1') ? 'Bearer C' : 'Bearer F')) return json({ message: 'Unauthenticated.' }, 401);
  const cf = (result) => json({ success: true, result });
  switch (call) {
    case 'GET /api/v1/servers': return json([{ uuid: 's1', name: 'pi' }]);
    case 'GET /api/v1/applications': return json(world.apps);
    case 'GET /api/v1/projects': return json(world.projects);
    case 'POST /api/v1/projects': world.projects.push({ uuid: 'p1', name: body.name }); return json({ uuid: 'p1' }, 201);
    case 'GET /api/v1/projects/p1': return json({ uuid: 'p1', environments: [{ name: 'production' }] });
    case 'POST /api/v1/applications/dockerimage': world.apps.push({ uuid: 'a1', name: body.name, fqdn: body.domains, docker_registry_image_name: body.docker_registry_image_name, tag: body.docker_registry_image_tag }); return json({ uuid: 'a1' }, 201);
    case 'PATCH /api/v1/applications/a1': world.apps[1].tag = body.docker_registry_image_tag; return json({ uuid: 'a1' });
    case 'GET /api/v1/applications/a1/envs': return json(world.envs);
    case 'POST /api/v1/applications/a1/envs': world.envs.push(body); return json({ uuid: 'e' }, 201);
    case 'GET /api/v1/applications/a1/storages': return json({ persistent_storages: world.disks });
    case 'POST /api/v1/applications/a1/storages': world.disks.push(body); return json({}, 201);
    case 'POST /api/v1/deploy': if (world.getOnlyDeploy) return json({ message: 'Method not allowed' }, 405); // falls through
    case 'GET /api/v1/deploy': return json({ deployments: [{ deployment_uuid: 'd1' }] });
    case 'GET /api/v1/deployments/d1': return json({ status: world.deployment, logs: '[{"output":"image not found"}]' });
    case 'GET /zones': return cf(q.get('name') === 'new.test' ? [{ id: 'z', account: { id: 'acc' } }] : []);
    case 'GET /accounts/acc/cfd_tunnel': return cf([{ id: 'vm', name: 'vm', status: 'down' }, { id: 'pi', name: 'pi', status: 'healthy' }]);
    case 'GET /accounts/acc/cfd_tunnel/vm/configurations': return cf({ config: { ingress: [{ hostname: '*.new.test', service: 'https://localhost:443' }, { service: 'http_status:404' }] } });
    case 'GET /accounts/acc/cfd_tunnel/pi/configurations': if (world.emptyFrom && ++world.reads >= world.emptyFrom) return cf({ config: null }); return cf({ config: { ingress: world.routes, warp: true } });
    case 'PUT /accounts/acc/cfd_tunnel/pi/configurations': world.routes = world.dropRoute && body.config.ingress.length > 3 ? body.config.ingress.slice(0, 2) : body.config.ingress; return cf({});
    case 'GET /zones/z/dns_records': return cf(world.dns);
    case 'POST /zones/z/dns_records': world.dns.push(body); return cf({});
    default: return json({ message: 'unexpected ' + call }, 404);
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const root = mkdtempSync(join(tmpdir(), 'live-test-'));
after(() => { server.close(); rmSync(root, { recursive: true, force: true }); });

const run = (extra = {}) => deployLive({
  root, project: 'shop', env: 'production', log: () => {}, pause: 1, cloudflareApi: base, tokens: { coolify: 'C', cloudflare: 'F' },
  // The fake Coolify lives on localhost, so the tunnel is found through a route for that name.
  config: { domain: 'new.test', coolify: base },
  plan: { host: 'shop.new.test', image: 'ghcr.io/x/shop', tag: 't1', port: 3000, appName: 'shop-production', envNames: ['ADMIN_PASSWORD'], volume: { name: 'v', mount: '/data' } },
  checkSite: async () => 200, ...extra,
});
beforeEach(() => { world.routes[0].hostname = '127.0.0.1'; });

test('a first deployment adds one route in front and keeps every old one', async () => {
  const old = structuredClone(world.routes);
  const r = await run();
  assert.equal(r.status, 200);
  assert.deepEqual(world.routes.slice(1), old);
  assert.deepEqual(world.routes[0], { hostname: 'shop.new.test', service: 'https://localhost:443', originRequest: { noTLSVerify: true } });
  assert.equal(world.dns[0].content, 'pi.cfargotunnel.com');
  assert.equal(world.disks[0].mount_path, '/data');
  const saved = readFileSync(join(root, '.env'), 'utf8');
  assert.ok(saved.includes(`SHOP_ADMIN_PASSWORD=${world.envs[0].value}`));
  assert.ok(readdirSync(join(root, 'deploy-output/shop')).some((f) => f.startsWith('tunnel-before-')));
});
test('a second deployment reuses everything and only changes the image tag', async () => {
  await run();
  world.calls = [];
  await run({ plan: { host: 'shop.new.test', image: 'ghcr.io/x/shop', tag: 't2', port: 3000, appName: 'shop-production', envNames: ['ADMIN_PASSWORD'], volume: { name: 'v', mount: '/data' } } });
  assert.equal(world.apps[1].tag, 't2');
  assert.deepEqual(world.calls.filter((c) => !c.startsWith('GET')), ['PATCH /api/v1/applications/a1', 'POST /api/v1/deploy']);
});
test('older Coolify versions that only accept GET for a deployment work too', async () => {
  world.getOnlyDeploy = true;
  assert.equal((await run()).status, 200);
});
test('a failed deployment never opens the address', async () => {
  world.deployment = 'failed';
  await assert.rejects(run(), /ended as "failed"/);
  assert.deepEqual([world.routes.length, world.dns.length], [3, 0]);
  assert.match(readFileSync(join(root, 'deploy-output/shop/deployment.log'), 'utf8'), /image not found/);
});
test('an address that already points elsewhere stops everything before the first change', async () => {
  world.dns = [{ type: 'A', content: '203.0.113.9' }];
  await assert.rejects(run(), /Not touching it/);
  assert.deepEqual(world.calls.filter((c) => !c.startsWith('GET')), []);
});
test('an address that the tunnel already sends elsewhere stops everything before the first change', async () => {
  world.routes.unshift({ hostname: 'shop.new.test', service: 'http://localhost:9999' });
  await assert.rejects(run(), /already has a tunnel route/);
  assert.deepEqual(world.calls.filter((c) => !c.startsWith('GET')), []);
});
test('an unrelated application with the same name is not taken over', async () => {
  world.apps.push({ uuid: 'a1', name: 'shop-production', fqdn: null, docker_registry_image_name: 'someone/else' });
  await assert.rejects(run(), /Not touching it/);
  assert.deepEqual(world.calls.filter((c) => !c.startsWith('GET')), []);
});
test('an address used by another application on a port is noticed', async () => {
  world.apps[0].fqdn = 'https://shop.new.test:3000';
  await assert.rejects(run(), /already used by/);
});
test('an empty answer just before the update never wipes the tunnel', async () => {
  const old = structuredClone(world.routes);
  world.emptyFrom = 2;
  await assert.rejects(run(), /differ from the ones read at the start/);
  assert.deepEqual(world.routes, old);
  assert.ok(!world.calls.some((c) => c.startsWith('PUT')));
});
test('a missing database address is asked for, never made up', async () => {
  const plan = { host: 'shop.new.test', image: 'ghcr.io/x/shop', tag: 't1', port: 3000, appName: 'shop-production', envNames: ['DATABASE_URL'], volume: { name: 'v', mount: '/data' } };
  await assert.rejects(run({ plan }), /SHOP_DATABASE_URL/);
  assert.deepEqual(world.calls.filter((c) => !c.startsWith('GET')), []);
});
test('a wrong token stops everything before the first change', async () => {
  await assert.rejects(run({ tokens: { coolify: 'C', cloudflare: 'bad' } }), /Cloudflare refused/);
  assert.deepEqual(world.calls.filter((c) => !c.startsWith('GET')), []);
});
test('if old tunnel routes vanish, the old configuration is restored', async () => {
  const old = structuredClone(world.routes);
  world.dropRoute = true;
  await assert.rejects(run(), /restored/);
  assert.deepEqual(world.routes, old);
});
test('an older website that stops answering is reported', async () => {
  let n = 0;
  const r = await run({ checkSite: async (u) => (u === 'https://old.test' && n++ > 0 ? 502 : 200) });
  assert.match(r.broken[0], /was 200, now 502/);
});
test('an empty tunnel still gets a catch-all rule', () => {
  assert.deepEqual(addRoute({}, 'a.test').config.ingress.at(-1), { service: 'http_status:404' });
});
