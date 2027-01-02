---
target: infra/new-site-on-coolify.md
reason: v1 was written before the script could deploy. It described manual steps (webhook, port, volume, tunnel route) that scripts/deploy.mjs --live now does, asked for a registry login that a public image does not need, and required a wildcard tunnel route that turned out to be unnecessary. It also missed what the first real deployment showed - the image workflow must be started by hand, a new address can show error 1033 before it is deployed, plain http is not redirected, and only a real form entry proves that the site works. The new version follows the script and covers those points.
---
# Put a new website on Coolify (Raspberry Pi)

Use when: a website goes to staging or production for the first time.

`scripts/deploy.mjs --live` does everything on Coolify and Cloudflare through their APIs. No browser or login is needed. Your work is to prepare, start the image build, run the script, and check the result. Run every command from the repository root. `<name>` is the directory name in `projects/`.

## 1. Check first. If something is missing, report it and stop

- `config.json` exists. `coolify` in it is Coolify's HTTPS address on the domain, not an IP: the script uses it to find the right tunnel. `image_registry` is `ghcr.io/<repository owner in lowercase>`.
- `.env` has `COOLIFY_TOKEN` and `CLOUDFLARE_TOKEN`. Check that they are filled in without printing them. The user creates them once for all websites:
  - Coolify: read, write, deploy.
  - Cloudflare: Cloudflare Tunnel Edit, DNS Edit, Zone Read, limited to the domain.
- The server has free RAM and disk. Every website shares one machine and Coolify does not report this. If you have no access to the server, say in your report that it was not checked. The script limits each website to 256 MB of RAM.
- For production: the coordinator has said that the user agreed.

## 2. Prepare the files

**`web/Dockerfile`, before judging.** It is part of the judged code, so any later change to it needs a new PASS. Start from `projects/writing-class/web/Dockerfile`. It must:

- work on ARM64 and have `EXPOSE 3000` (the image workflow tries port 3000);
- answer 200 on `/health`, even when no environment variables are set;
- create the data directory and give it to the non-root user, or the website cannot save anything.

**`deploy.json`.** It can change without judging again:

```json
{
  "name": "<name>",
  "subdomain": { "staging": "<address>-staging", "production": "<address>" },
  "port": 3000,
  "volume": { "name": "<name>-data", "mount": "/data" },
  "env": ["ADMIN_PASSWORD"]
}
```

- `name` must equal the directory name, or the server looks for an image that was never built.
- Use one level of subdomain only: `shop-staging`, not `staging.shop`. Cloudflare's free certificate does not cover a second level.
- Fill in both subdomains, even for staging only: the image workflow checks the production one.
- Keep `volume` and `env` even if the website needs neither; `env` can be `[]`.
- Get these right before the first live run. On later runs the script updates the image and adds missing variables and volumes, but does not change the port or address of an existing application.

**Environment variables.** The script reads the value of `ADMIN_PASSWORD` from `.env` as `<NAME>_ADMIN_PASSWORD` (capitals, hyphens become underscores). If it is not there, the script **generates a random value** and adds it to `.env`. That is right for passwords and wrong for anything else, such as `DATABASE_URL`: the user must put that value in `.env` before the live run. Staging and production read the same name, so a database website needs the value changed between the two. Values already in Coolify are never overwritten. (Databases have not been tried with this script yet.)

## 3. Preview and report

```bash
node scripts/deploy.mjs --project <name> --env staging
```

`--env` is `staging` unless you say `production`. Fix everything under "NOT ready to deploy", then send the address and the steps to the coordinator. Note the image name and tag in step 2 of the preview.

## 4. Build the image

1. The coordinator commits and pushes `web/`, `deploy.json` and `judging/scorecard.json`.
2. Pushing does not start the build. Start it, then wait for it to succeed:

```bash
gh workflow run image.yml -f project=<name>
gh run list --workflow image.yml --limit 1
# The same through the REST API:
gh api -X POST repos/<owner>/<repo>/actions/workflows/image.yml/dispatches -f ref=<branch> -f 'inputs[project]=<name>'
```

3. Check that the server can download it without logging in. Use the name and tag from the preview:

```bash
image=<owner>/<name>; tag=<tag>
token=$(curl -fsS "https://ghcr.io/token?service=ghcr.io&scope=repository:$image:pull" | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -sS -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $token" -H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json' "https://ghcr.io/v2/$image/manifests/$tag"
```

`200`: go on. `404`: this tag was not built; compare it with the tag in the workflow summary. Refused when asking for the token: the package is private or does not exist; if the build succeeded, the user has to make the package public in GitHub.

## 5. Deploy

```bash
node scripts/deploy.mjs --project <name> --env staging --live
```

Allow 10 minutes; it usually takes under 3. It is safe to run again: it reuses what exists and keeps the saved data. The address opens only after the application is running.

Read the list of older websites printed in step 1. "Still answer the same as before" also applies to a website that was already down. Report any that did not answer, and any wildcard listed as "Not checked".

## 6. Check it yourself. The script only opens `/health`

1. Open `https://<address>/` and look at the page, pictures and styles included.
2. Send one real booking or sign-up through the public address, with "TEST" in the name. Field names are in `contract.json`.
3. Find it in the owner's list, without printing the password or other people's rows:

```bash
node --env-file=.env -e '
const [url, key] = process.argv.slice(1);
fetch(url, { headers: { authorization: "Basic " + btoa("admin:" + process.env[key]) } })
  .then(async (r) => console.log(r.status, (await r.text()).split("\n").filter((l) => l.includes("TEST"))));
' https://<address>/<list path from contract.json> <NAME>_ADMIN_PASSWORD
```

4. On staging, run the live command again and repeat step 3. The entry must still be there; this proves that the volume works.
5. Run `curl -sI http://<address>/`. If it answers 200 instead of redirecting to https, tell the coordinator: the user can turn on "Always Use HTTPS" for the domain in Cloudflare. The token cannot do it, and it applies to every website on the domain.

Report the address, the name of the password variable in `.env` (never its value), the TEST entry that is still in the list, and what you could not check.

## If something goes wrong

Never delete or redirect an existing record, route or application to get past an error.

| You see | Do this |
| --- | --- |
| HTTP 530, "error code: 1033" **before** deploying | Normal when a wildcard record (`*.<domain>`) points to a tunnel on a machine that is off. Go on: the script adds an exact record and route on the running server's tunnel, and they win. Leave the wildcard alone. |
| The same **after** deploying | The tunnel on the server is down. Report it. |
| The code "changed after it was judged", only in GitHub | Not everything was pushed, or `web/` has a local file that Git ignores. The fingerprint counts every file except `data/` and `node_modules/`. |
| "Expected one Coolify server" | Report it: `config.json` needs `"server": "<name from the message>"`. |
| "Expected one running tunnel", found 0 | The server's tunnel is down, `coolify` in `config.json` is wrong, or the tunnel's routes are kept in a file on the server instead of in Cloudflare. |
| The address is already used, or already has a record or route | Choose another subdomain in `deploy.json`. |
| Refused with 401 or 403, or "cannot see the domain" | The token has expired or lacks a permission from section 1. The user has to replace it. |
| The deployment "ended as failed" | Read `deploy-output/<name>/deployment.log`. The address was not opened. |
| "WARNING, an older website changed" | Open that website, then report it at once. The earlier routes are in `deploy-output/<name>/tunnel-before-*.json`. |
| ERR_TOO_MANY_REDIRECTS | Use `https-redirect-loop.md`. |
