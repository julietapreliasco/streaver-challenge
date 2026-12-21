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

## Try it offline

The app keeps working on a bad connection: loaded posts stay visible, and deletes made with no connection wait in a queue until the server answers. Opening the app with no connection needs a production build, because the service worker that caches the page only runs there:

```bash
npm run build
npm start
```

1. Open [http://localhost:3000/posts](http://localhost:3000/posts) once while online.
2. In DevTools, open **Network** and choose **Offline** (or stop the server).
3. Reload: the page opens with the last posts, and the filter still works. A delete waits as "Pending deletion" and syncs when the connection returns.

`npm run dev` never registers the service worker, and it removes one left by an earlier `npm start` on the same address. The service worker covers all of `http://localhost:3000`, so before running another project on that port, remove it in DevTools: **Application** → **Service workers** → **Unregister**.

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
