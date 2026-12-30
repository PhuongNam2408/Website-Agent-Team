# HTTPS redirect loop

Use when: the browser shows ERR_TOO_MANY_REDIRECTS, or curl shows a 307 back to the same address.

**Confirm it on the server:**

```bash
curl -k -I http://localhost:80 -H "Host: <domain>"
```

`307` with `Location: https://<domain>/` confirms it.

**Cause:** the tunnel sends traffic to `http://localhost:80` while the Coolify application redirects HTTP to HTTPS. The request goes out and comes straight back.

**Pick one fix:**

1. Point the tunnel route at `https://localhost:443` with "Disable TLS certificate verification" on. Preferred, because it fixes every website at once.
2. Turn off "Redirect HTTP to HTTPS" under the application's Domains.

Run the curl command again and expect 200.
