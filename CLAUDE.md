@AGENTS.md

## Stack
- Next.js (App Router), TypeScript, Prisma, SQLite, Tailwind CSS, Zod
- Ask before adding any other dependency

## Commands
- `npm run dev`: start the app
- `npm run lint`: lint
- `npm run typecheck`: generate the Next.js route types, then typecheck
- `npm test`: run the tests once (`vitest run`)
- `npm run test:watch`: tests in watch mode, for local development only
- `npm run setup`: apply the migrations and seed the database (fresh clone)
- `npm run db:migrate`: regenerate the client, then create and apply a migration (`npm run db:migrate -- --name <change>`)
- `npm run db:seed`: reset the tables to the seed snapshot
- `npm run db:reset`: drop, migrate and seed. Prisma blocks it for AI agents: ask the user to run it
- Database rules live in `prisma/CLAUDE.md`, API rules in `app/api/CLAUDE.md`

## Conventions
- Simplicity first: add an abstraction, pattern or dependency only when a current requirement needs it. Simple does not mean skipping validation, error handling or tests
- Strict TypeScript: no `any`; derive types from Prisma and the Zod schemas
- Validate API inputs and return correct HTTP status codes with a consistent error shape
- Design for bad connections: keep loaded data visible on failure, offer retry, never lose user actions silently
- Every async view handles loading, empty, error and success states
- Accessible UI: the dialog handles focus, keyboard and Escape
- Test the critical paths: filter, delete and error states
- Code, commits and docs in English; small, descriptive commits

## Workflow
- The plan is in `docs/plan.md`. Work on one step at a time and propose a plan before coding
- Check the current Next.js and Prisma docs before using their APIs
- Log every assumption or trade-off in `assumptions.md` when it is made, with the reason
- Before each commit, lint, typecheck and tests must pass
- To close a step, run `/close-step`, then the `reviewer` subagent on the diff
- A fresh clone must run using only the README steps

## Git workflow
- One branch and one pull request per plan step, named `type/short-name`
- Never run `git add`, `git commit` or `git push`: the user stages, commits and pushes. Suggest the commit messages instead
- Commits follow Conventional Commits without a scope or ticket id: `type: imperative summary`. Types: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`
- Pull requests follow `.github/pull_request_template.md`

## Enforced rules
Hooks and permissions in `.claude/settings.json` enforce some of these rules. They are guardrails, not a security boundary:
- `git add`, `git commit` and `git push` are denied
- Adding or removing a dependency (`npm install <pkg>`, `npm uninstall`, and the pnpm, yarn and bun equivalents) is blocked. `npm install` and `npm ci` are allowed
- ESLint runs on every edited JS/TS file and reports errors back
