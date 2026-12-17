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
