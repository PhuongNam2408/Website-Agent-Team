# Put a new website on Coolify (Raspberry Pi)

Use when: a website goes to staging or production for the first time.

The domain, Coolify address and server size are in `config.json`. If that file is missing, tell the coordinator.

**Check first. If anything is missing, stop and report.**

- The server has enough RAM and disk left. Every website shares one machine.
- The Cloudflare tunnel has a `*.<domain>` route to `https://localhost:443` with "Disable TLS certificate verification" on.
- The GitHub token (`read:packages`) and the Coolify token have not expired. Both are often created with a 30-day limit.

**Then**

1. Build the image in GitHub Actions for `linux/arm64` and push it to GHCR. Never build on the Pi.
2. Run `node scripts/deploy.mjs --project <name>` to preview the steps.
3. Database, if needed: `postgres:16-alpine`. Put its internal Postgres URL in `DATABASE_URL`. Never paste it into a file.
4. The port in Coolify must equal the port the app listens on.
5. Attach a volume to the data directory, or every redeployment wipes the data.
6. Take the webhook from the **application**, not from the database, and use Coolify's HTTPS address, not an IP.
7. Open the real address and expect 200. Open the older websites too; they must still work.
