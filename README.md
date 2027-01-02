# Website Agent Team

You describe a website, in any language. A team of AI agents does the rest, and you only talk to one of them: the coordinator.

> **Status:** the team has built and deployed its first real website, [`projects/coffee-shop/`](projects/coffee-shop), on a Raspberry Pi with Coolify and a Cloudflare tunnel. That is one run, led by one coordinator session. Expect rough edges.

## See it in one minute

You need Node 22 or newer, and Chrome or Edge. There are no packages to install, and it uses no tokens.

```bash
npm run demo     # watch the team handle broken work, from failing it to learning from it
npm run web      # open the sample website at http://localhost:3000
```

The demo hands in work with two bugs on purpose. The judge opens the website in a real browser, fills in the form, submits it, and gives it **3.6/10**. The fixed version gets **10/10**.

![Left: the schedule table runs off the phone screen; the red line marks the screen edge. Right: the fixed version fits.](docs/images/before-after.png)

## Who is on the team

```mermaid
flowchart TD
    U([You]) <--> C[Coordinator]
    C <--> D[Designer]
    C <--> F[Frontend]
    C <--> B[Backend]
    C <--> T[Tester]
    C <--> I[Infra]
    C <-->|sends work, gets a score| J[Judge]
    D -.- P1[(playbooks)]
    F -.- P2[(playbooks)]
    B -.- P3[(playbooks)]
    T -.- P4[(playbooks)]
    I -.- P5[(playbooks)]
    J -.- P6[(playbooks)]
    C -.- P0[(playbooks)]
```

- **Each agent can only write to its own part.** If Frontend tries to edit a Backend file, it is blocked. The rules are in [`ownership.json`](.claude/hooks/ownership.json).
- **The judge never fixes the work and never hears the author's excuses.** It only looks at the result.
- **A shared contract**, [`contract.json`](projects/writing-class/contract.json), names every data field so Frontend and Backend cannot misunderstand each other.

## How playbooks update themselves

Agents write their own playbooks, but they cannot approve them.

```mermaid
flowchart LR
    A[Real work done<br>and scored] --> B[Agent writes<br>a proposal]
    B --> C{Whose playbook?}
    C -->|Specialist| D[Gate judges the old<br>and new work again]
    D -->|Better| E[Accepted, new version saved]
    D -->|Not better| F[Rejected, old version stays]
    C -->|Judge| G[You decide]
    G --> E
```

The gate judges both pieces of work itself and ignores any score the agent claims. The judge's own playbooks always go through you, otherwise it could lower its own bar. Work that a machine cannot score yet, such as design, also waits for you.

```bash
npm run playbook -- list
npm run playbook -- rollback frontend/signup-form.md
npm run playbook -- verify      # find playbooks changed behind the gate
```

## Which file to open first

| To see | Open |
| --- | --- |
| How the coordinator works | [`build-website/SKILL.md`](.claude/skills/build-website/SKILL.md) |
| What an agent looks like | [`agents/judge.md`](.claude/agents/judge.md) |
| What a playbook looks like | [`https-redirect-loop.md`](playbooks/infra/https-redirect-loop.md) |
| What a rubric looks like | [`site-with-form.json`](playbooks/judge/site-with-form.json) |
| What the agents built themselves | [`projects/coffee-shop/`](projects/coffee-shop) |
| A smaller example, written by hand | [`projects/writing-class/`](projects/writing-class) |
| A scorecard with screenshots | [`judging/scorecard.md`](projects/writing-class/judging/scorecard.md) |

Both the coffee shop and the writing class are made up.

## Use it with Claude Code

Open Claude Code in this directory and type:

```
/build-website A website for a coffee shop, with a form to book a table
```

The team stops and waits for you three times: to approve the brief, the design, and going live.

## Put a website online

Once per computer: copy `config.example.json` to `config.json`, and `.env.example` to `.env`, and fill them in. Git ignores both files. `.env.example` says which permissions the two tokens need.

```bash
node scripts/deploy.mjs --project coffee-shop --env production          # preview, sends nothing
node scripts/deploy.mjs --project coffee-shop --env production --live   # really deploys
```

The image must exist first: run the `image` workflow on GitHub. Only code that passed the judge can be built or deployed. The script adds one application, one tunnel route and one DNS record. It never deletes anything, and it checks your other websites before and after.

## What is missing

- A check of free RAM and disk before deploying; Coolify's API does not report them.
- Automatic rollback when a deployment goes wrong, and backups of saved data.
- A Next.js and PostgreSQL starter. Both websites use plain Node.
- Rubrics that a machine can score for design and infrastructure.
- The ownership hook was not active during the first real run, which used a cloud session, so the coordinator checked by hand who wrote which file.
- The hook cannot catch every way to write a file from the shell. `verify` finds changed playbooks, but not code in `projects/` written by the wrong agent.
