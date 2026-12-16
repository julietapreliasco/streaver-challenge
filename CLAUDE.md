## Stack
- Next.js (App Router), TypeScript, Prisma, SQLite, Tailwind CSS, Zod
- Ask before adding any other dependency

## Commands
- `npm run dev`: start the app
- `npm run lint`: lint
- `npx tsc --noEmit`: typecheck
- Add the test, migration and seed commands once they exist

## Conventions
- Simplicity first: add an abstraction, pattern or dependency only when a current requirement needs it. Simple does not mean skipping validation, error handling or tests
- Strict TypeScript: no `any`; derive types from Prisma and the Zod schemas
- Validate API inputs and return correct HTTP status codes with a consistent error shape
- Design for bad connections: keep loaded data visible on failure, offer retry, never lose user actions silently
- Every async view handles loading, empty, error and success states
- Accessible UI: the dialog handles focus, keyboard and Escape
- Test the critical paths: filter, delete and error states
- Code, commits and docs in English; small, descriptive commits
- Commits follow Conventional Commits without a scope or ticket id: `type: imperative summary`. Types: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`

## Workflow
- Work on one step at a time and propose a plan before coding
- Check the current Next.js and Prisma docs before using their APIs
- Log every assumption or trade-off in `assumptions.md` when it is made, with the reason
- Never run `git add` or `git commit`: the user stages and commits. Suggest the commit message instead
- Before each commit, lint, typecheck and tests must pass
- A fresh clone must run using only the README steps