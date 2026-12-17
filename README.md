# Streaver Challenge

A Next.js app to list blog posts, filter them by author (`userId`) and delete them. It is built for users on bad or unstable connections.

## Stack

Next.js (App Router), TypeScript, Prisma, SQLite, Tailwind CSS and Zod.

## Getting started

Requirements: Node.js 22.22.2+, 24.15+ or 26+ (`.nvmrc` pins the version used in development and CI).

```bash
npm install
npm run setup
npm run dev
```

`npm run setup` creates the SQLite database (`prisma/dev.db`), applies the migrations and seeds 10 users and 100 posts. The connection string is in `.env`, committed on purpose.

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev`: start the development server
- `npm run build`: build for production
- `npm run lint`: run ESLint
- `npm run typecheck`: generate the Next.js route types, then typecheck
- `npm test`: run the tests once
- `npm run test:watch`: rerun the affected tests on every change
- `npm run setup`: apply the migrations and seed the database
- `npm run db:migrate`: create and apply a migration after a schema change
- `npm run db:seed`: reset the tables to the seed data
- `npm run db:reset`: drop the database, apply the migrations and seed it again

## Assumptions

Assumptions and trade-offs are logged in [assumptions.md](assumptions.md).
