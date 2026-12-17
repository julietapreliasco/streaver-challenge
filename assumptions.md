# Assumptions

Assumptions and trade-offs made during development, with the reason for each.

## Setup

- **Next.js 16 with the App Router.** It is the current default from `create-next-app`, and the challenge only asks for Next.js.
- **Node.js 20.9 or later.** It is the minimum version Next.js 16 requires (`engines` field in its `package.json`).
- **`.nvmrc` pins Node 26 and `engines` sets the floor at 20.9.** `.nvmrc` picks the version used to develop and test the project (the current LTS), so `nvm use` gives everyone the same one. `engines` keeps the real minimum that Next.js needs, so older supported versions are not turned away.
- **Tailwind CSS for styling.** The challenge suggests it for the card UI, and it ships with `create-next-app`.
- **Zod for input validation.** It validates API inputs at runtime and gives TypeScript types from the same schema.
- **The README lists only commands that already exist.** A fresh clone must run with the README steps alone, so new commands are added when they are created.
- **`experimental.agentFeedback` is disabled.** `create-next-app` enabled it. With it on, `next dev` writes a block into `AGENTS.md` that tells coding agents to send usage feedback to the Next.js team. The project does not need it, and it adds instructions unrelated to the challenge. With the flag off, `next dev` removes the block itself.
- **`cacheComponents` and `partialPrefetching` stay enabled.** They are the `create-next-app` defaults, and the Next.js docs say to enable them together: `cacheComponents` without `partialPrefetching` logs a warning. Both become the default in the next major version.

## AI tooling

- **Claude Code tooling is committed to the repo.** `.claude/settings.json`, the hooks, the `close-step` skill and the `reviewer` subagent are part of how the project is built, so anyone who clones it gets the same rules. Personal settings stay out of git (`.claude/settings.local.json`, `CLAUDE.local.md`).
- **`CLAUDE.md` imports `AGENTS.md`.** Claude Code does not read `AGENTS.md` when a `CLAUDE.md` exists, so without the import it would miss the Next.js warning that this version differs from its training data.
- **The hooks are plain Node scripts.** Node is already required, so they need no `jq` and run on any OS. The dependency rule is a pure function that can be unit tested.
- **Permissions and hooks are guardrails, not a security boundary.** They match command text, so they catch the usual mistake but not a deliberate bypass such as `git -C . commit`. The dependency hook also blocks commands that only mention an install inside a string: a false positive is cheaper than a missed install.
- **The lint hook reports and does not block.** It runs after the file is written, so it sends the errors back to Claude to fix. Typecheck is not in a hook because `tsc` checks the whole project and is too slow for every edit; `/close-step` and CI run it.
- **The `reviewer` subagent has Bash.** It needs `git diff`, so its read-only rule lives in its prompt and in the git deny rules, not in its tool list.
- **`docs/plan.md` is the public plan in English.** Personal notes stay out of the repo.
