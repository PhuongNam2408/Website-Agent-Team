# Website Agent Team

You describe a website, in any language. A team of AI agents does the rest, and you only talk to one of them: the coordinator.

> **This is a demo of the idea.** The machinery (judging tool, playbook gate, ownership hook, sample website) really runs and has tests. The agents have their instructions, but **they have not built a website in Claude Code yet**. Nothing is connected to a real Coolify.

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
| What a project leaves behind | [`projects/writing-class/`](projects/writing-class) |
| A scorecard with screenshots | [`judging/scorecard.md`](projects/writing-class/judging/scorecard.md) |

`projects/writing-class/` was written by hand as an example. The agents did not make it. The class and its content are made up.

## Use it with Claude Code

Open Claude Code in this directory and type:

```
/build-website A website for a coffee shop, with a form to book a table
```

The team stops and waits for you three times: to approve the brief, the design, and going live.

Copy `config.example.json` to `config.json` and fill in your domain. Git ignores that file. Tokens never go into any file.

## What is missing

- One website built from start to finish by the real agents.
- A connection to Coolify. `scripts/deploy.mjs` only prints the plan.
- A Next.js and PostgreSQL starter. The sample website uses plain Node so it runs right away.
- Rubrics that a machine can score for design and infrastructure.
- The hook cannot catch every way to write a file from the shell. `verify` finds changed playbooks, but not code in `projects/` written by the wrong agent.
