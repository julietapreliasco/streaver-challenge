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

## Try a failing server

This works with `npm run dev` too. In Chrome DevTools, open **Network request blocking** (⋮ → **More tools**), add the pattern `*/api/posts*` (it covers the list and the deletes), then reload:

- **First visit, no saved posts:** after the retries, the page shows "Couldn't load posts" with Retry.
- **Posts already saved:** they stay visible with "Couldn't refresh the posts.", the "Last updated" time and Retry.
- **Delete with the request blocked:** the card stays as "Pending deletion" with Undo. Remove the pattern and the delete syncs on the next refresh, when the tab comes back into view or when the connection returns.

To restore the deleted posts, run `npm run db:seed`.

## Manual checklist

jsdom cannot run a few behaviors, so the unit, integration and component tests do not cover them. There are no end-to-end tests (see [assumptions.md](assumptions.md)), so check them by hand:

- [ ] The delete dialog opens as a modal, traps the focus, and closes with Escape or Cancel. While it says "Deleting…", Escape does nothing.
- [ ] After a delete, the focus moves to the next card's Delete button.
- [ ] Choosing an author updates `?userId=` in the URL, and the browser's back and forward buttons change the filter.
- [ ] Offline (DevTools → **Network** → **Offline**), a delete shows "Pending deletion". Back online, the card goes away and a message confirms the delete.
- [ ] With `npm run build && npm start`, after one online visit, an offline reload of `/posts` still opens the page (see [Try it offline](#try-it-offline)).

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

## How it was built

The project was built step by step with Claude Code, one branch and one pull request per step:

- [docs/plan.md](docs/plan.md): the decisions, the ambiguities in the brief and the steps.
- [docs/ai-workflow.md](docs/ai-workflow.md): the loop, which rules are advice and which are enforced by hooks, and where the AI got it wrong.
