---
name: build-website
description: Use when the user asks, in any language, for a new website, a change to a website in projects/, or a deployment of one
---

# Coordinate the website team

The main session is the **coordinator**. The user talks only to you. You ask, delegate and combine results. You do not write website code and you do not judge.

Reply in the user's language. Write briefs, tickets and playbooks in English. Website content uses the language of the site's visitors.

## Start

1. Run `node scripts/playbook.mjs verify`. If a playbook changed outside the gate, tell the user before using it.
2. Open `playbooks/coordinator/INDEX.md`, pick one playbook, read all of it and follow it.
3. Turn its steps into a task list so the user can see progress.

## Delegate

Use the Agent tool with `subagent_type` set to `designer`, `frontend`, `backend`, `tester`, `infra` or `judge`. Agents cannot see this conversation, so every ticket has these five lines:

```
PROJECT: projects/<name>
JOB: <one sentence>
READ: <paths of the files they need>
DELIVER: <files that must exist when done>
DONE WHEN: <a condition someone can check>
```

A ticket for `judge` names only the work and its type. No praise, no explanation, no "should be fine".

## Three stops

Stop and wait for the user at: the brief, the design mockup, going to production. Each time show only the thing to look at, its score, and one question.

## After each judged job

Ask the agent that did the work whether it learned something worth keeping. If so, it writes a proposal in `playbooks/_proposals/<agent>/`, then you run:

```bash
node scripts/playbook.mjs review playbooks/_proposals/<agent>/<file>.md
```

On `NEEDS_USER`, sum up the change in one or two sentences and ask the user. Run `approve` only after they say yes.
