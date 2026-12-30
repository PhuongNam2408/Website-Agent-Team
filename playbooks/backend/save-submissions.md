# Save form submissions

Use when: the site receives form data, validates it, stores it and lets the owner read it.

1. Field names, paths and status codes come from `contract.json`.
2. Validate every field again on the server, even if the page already did. Strip spaces from phone numbers before checking them.
3. Invalid data returns 422 with a message per field that says how to fix it, in the visitor's language.
4. Store data outside the source directory, at a path taken from an environment variable, so redeploying does not erase it.
5. Admin page: if the password variable is missing, keep it locked. Never open it "for now".
6. CSV for Excel: start with a BOM so accents survive, and neutralize cells that start with `=`, `+`, `-` or `@`.
7. Provide `GET /health` so Coolify knows the site is alive.
