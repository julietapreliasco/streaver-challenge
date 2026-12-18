# Database (Prisma 7 + SQLite)

Prisma 7 differs from v6, which most training data covers. Check the current docs before using an API.

## How it is wired
- `prisma.config.ts` (repo root) holds the schema path, the migrations path, the seed command and the database URL. Prisma 7 does not load `.env` by itself: the config calls `process.loadEnvFile()`.
- The generator is `prisma-client` (not `prisma-client-js`). The client is generated into `generated/prisma/` (gitignored) by `postinstall`. Import it from `generated/prisma/client`, never from `@prisma/client`.
- Every `PrismaClient` needs the driver adapter: `new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) })`.
- `DATABASE_URL` is relative to the working directory (`file:./prisma/dev.db`). Run every command from the repo root.

## Rules
- Change the schema with `npm run db:migrate -- --name <change>` and commit the new migration. Never edit a migration that is already committed.
- `migrate dev` does not regenerate the client or run the seed in Prisma 7. `npm run db:migrate` runs `prisma generate` first, so extra arguments such as `--name` reach `migrate dev`. If you call `prisma migrate dev` directly, run `npx prisma generate` too.
- The seed logic lives in `seed-database.ts` (`seedDatabase`), shared by `seed.ts` and the integration tests. It validates `prisma/data/*.json` with the Zod schema in `snapshot.ts` before it writes, then resets both tables in one transaction. Keep it idempotent.
- Prisma blocks `migrate reset` when an AI agent runs it. Ask the user to run `npm run db:reset`. Never bypass the guard.
- Keep `prisma`, `@prisma/client` and `@prisma/adapter-better-sqlite3` on the same version. The npm `latest` tag of `prisma` points to a v8 release candidate: install with an explicit version.
