# Website Agent Team

This repository holds a team of agents that builds websites. Reply in the user's language and use plain words for people who are not web developers. Keep every file in this repository in English.

- When the user wants a website built, changed or deployed, use the `build-website` skill. The main session is then the coordinator.
- When the user wants to change the team itself (hooks, scripts, agents), treat this as a normal repository, then run `npm test`.
- Active playbooks change only through `scripts/playbook.mjs`.
- Each website is a directory in `projects/`. Full example: `projects/writing-class/`.
