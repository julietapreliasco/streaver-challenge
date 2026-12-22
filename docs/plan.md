# Plan

The challenge brief is the source of truth. This plan records how it is delivered: the decisions, the ambiguities and the steps.

## Context

The app lists posts from its own API (Next.js, Prisma and SQLite), filters them by author, deletes them through a confirmation dialog and shows errors. Users travel and have bad or unstable connections.

---

## 1. Decisions

**Product and architecture**
- **Data:** Route Handlers (`GET /api/posts`, `GET /api/users`, `DELETE /api/posts/:id`) that the client calls with fetch. The `GET` handlers call `await connection()`: with Cache Components and the synchronous better-sqlite3 driver, the build prerendered them with build-time data.
- **Filter:** a select with every author plus "All", synced with `?userId=`. It filters on the client over the full list, so it works offline with a single cache entry. The API has no `?userId=` (YAGNI).
- **Filter URL:** `history.pushState` writes it and `useSearchParams` reads it, so filtering works offline (`router.push` calls the server). `PostsView` goes inside `<Suspense>`, which Cache Components requires.
- **Post body:** the card clamps the body to 3 lines and offers "Show more" / "Show less" only when the text is cut. It works offline and needs no new route or endpoint.
- **Users:** fetched apart from the posts and never block them. If they fail, the author shows as "User N".
- **Pagination:** none, because the brief asks for all posts and there are 100. `Post.userId` has an index. To scale: cursor pagination and server-side filtering.
- **Fields:** Post is stored whole (id, userId, title, body). User keeps only id, name, username and email.
- **Seed:** reads a committed JSON snapshot (`prisma/data/*.json`), validated with Zod, and is idempotent. `db:reset` restores the data.
- **Errors:** a persistent inline banner with Retry and "Last updated" for loading, an error inside the dialog for a direct delete, and a hand-made accessible snackbar for every delete result outside the dialog: a confirmed delete, a queued delete and the outbox sync results. It shows one message at a time (the latest replaces the previous one), closes by itself after about 6 s unless hovered or focused, has a close button and no actions; a sync gives one summary message.
- **Runtime:** local only, no deploy, no Docker. A minimal CI with lint, typecheck, test and build.

**Unstable connections: approach B (A first, then B)**
- **A:** GET with an 8 s timeout, 2 retries (1 s and 2 s backoff) and a total budget of about 20 s. DELETE with a single attempt and a timeout. While retrying, the status reads "Slow connection, still trying…", with no attempt number. Loaded data stays visible. The online/offline indicator is informative only.
- **B:** a `localStorage` cache of the posts and users, versioned and validated with Zod (discarded if it fails validation), plus a delete outbox. The cache shows at once and the posts are fetched again behind it (stale-while-revalidate). The cache and the queue are pure modules in `lib/`, used by one hook, so they are tested without React.
- **A card never disappears until the server confirms the delete.**
  - Online: the dialog shows "Deleting…" and the card goes away on a 204.
  - No network or timeout: the card shows "Pending deletion · will sync when online" with Undo. Undo is disabled while the request is in flight.
  - 4xx: the delete is rolled back and an error is shown. 5xx: an error with Retry. A 404 with `code: "NOT_FOUND"` counts as success: the post is already gone, for example because the response to an earlier attempt was lost. A 404 without that code (such as a wrong URL) is treated like any other 4xx, so a bug does not look like a successful delete.
  - 5xx during sync: the item leaves the queue, the card shows "Couldn't delete · Retry" and the snackbar announces it.
- The outbox syncs on page load, on `visibilitychange`, after each successful GET and on `online`, with a flag so two syncs never run at once. A delete is queued when the fetch fails, never based on `navigator.onLine`.
- The visible list is derived from the server list and the outbox. The outbox lives in its own `useOutbox` hook, which `PostsView` combines with `usePosts` (a confirmed sync calls `removePost`).
- **Offline shell (step 8c):** a hand-written service worker (`public/sw.js`) caches the page, not the data. Navigations are network-first with a 4 s timeout and fall back to the cached `/posts` (whatever the `?userId=`); `/` with no network redirects to `/posts`. `/_next/static/*` is cache-first because it is hashed. On install it precaches `/posts` and the assets it references, so one online visit is enough. `/api/*` never goes through the service worker: the data stays in the `localStorage` cache and the outbox. It registers only in production; in development it unregisters any earlier service worker so it never serves stale code.
- Escape is blocked while the dialog shows "Deleting…".

**AI workflow** (see [ai-workflow.md](ai-workflow.md))
- **One branch and one PR per step** (`type/short-name`), with small commits.
- **Minimal, justified tooling.** Core idea: *CLAUDE.md gives advice, hooks enforce it.*

---

## 2. Requirements and ambiguities

**Explicit requirements:** Next.js and TypeScript in a GitHub repo with `assumptions.md` · Prisma and SQLite with User 1-N Post · a seed · a committed `.env` · `/posts` with cards · Delete with a confirmation modal · an error when loading or deleting fails · filter by `userId` (in the overview) · "some features" for bad connections.

| # | Ambiguity | Resolution |
|---|---|---|
| A1 | The filter has no step of its own | A select synced with the URL that filters on the client |
| A2 | "API/endpoint" versus Server Components | Route Handlers |
| A3 | Hard or soft delete | Hard delete. `npm run db:reset` restores the data |
| A4 | Which features for bad connections | Approach B |
| A5 | Paginate? | No. How it would scale is documented |
| A6 | `.gitignore` ignores `.env*` | `!.env`, and `.env*.local` stays ignored |
| A7 | Live seed or snapshot | A committed snapshot: deterministic and works without network |
| A8 | User fields | id, name, username and email |
| A9 | Where errors show | Banner, dialog and snackbar (see the decisions) |
| A10 | Public repo? | Confirm before delivery |

Each ambiguity is logged in `assumptions.md` when it is resolved in code.

---

## 3. Testing

- **Integration (the most valuable):** the Route Handlers against a real test SQLite database, without mocking Prisma: 200, 204, 400, 404, and 500 with a targeted `vi.spyOn`.
- **Components (Testing Library):** the filter, the dialog (focus, Escape, cancel), the four async states and the outbox states.
- **Unit:** pure logic only (Zod schemas, seed mapping, the queue).
- **E2E:** dropped (see step 9). What jsdom cannot run (the native `<dialog>`, real back and forward, the offline delete that syncs and the offline reload served by the service worker) is checked by hand with the checklist in the README.
- **Not tested:** snapshots, Prisma itself, styles.

---

## 4. The flow of each step

1. Create the branch `type/short-name`.
2. Short plan and a check of the current Next.js or Prisma docs.
3. Tests first where they apply, then the code (the hooks run on their own).
4. Log assumptions in `assumptions.md`.
5. Run the **`/close-step`** skill: lint, tsc and tests green, assumptions reviewed, commit messages and PR description.
6. Run the **`reviewer`** subagent on the diff.
7. The developer commits and opens the PR (with the template), then runs `/code-review` on it.
8. If the AI got something wrong, add an entry to the log in `docs/ai-workflow.md`.

---

## 5. Steps

| Step | Branch | What | Done when |
|---|---|---|---|
| 0 | `chore/repo-hygiene` | Remove `experimental.agentFeedback` from `next.config.ts`. Keep `cacheComponents` and `partialPrefetching` (logged in assumptions). Add `.nvmrc` and `engines`. Simplify `app/page.tsx`. Delete unused SVGs | lint and tsc green, no confusing boilerplate left |
| 0.5 | `chore/ai-harness` | The AI harness (see section 6) | The checks in section 6 pass |
| 1 | `chore/test-harness` | Vitest (ask first), `npm test` and `test:watch`, a CI workflow with lint, tsc, test and build, and the Node range of Vitest and jsdom in `engines` (`^22.22.2 || ^24.15.0 || >=26.0.0`). Testing Library and jsdom wait for step 4, where their first test is | The `guard-deps` tests pass locally and in Actions. README and CLAUDE.md list `npm test` |
| 2 | `feat/database` | User/Post schema with `onDelete: Cascade` and an index, migration, seed from the snapshot, `db:migrate`, `db:seed`, `db:reset` and `setup` scripts, committed `.env`, `prisma/CLAUDE.md`. Check Prisma 7 driver adapters (ask first) | A clean clone with `npm install && npm run setup` has 10 users and 100 posts. Running the seed twice does not duplicate data |
| 3 | `feat/api` | The three Route Handlers, Zod and the error shape `{ error: { code, message } }`, `app/api/CLAUDE.md` and `/security-review`. Create an `api-route` skill only if the pattern really repeats | Integration tests for 200, 204, 400, 404 (with `code: "NOT_FOUND"`) and 500. A DELETE shows in the next GET, with no stale cache |
| 4 | `feat/posts-page` | `/posts` following the Figma design, with cards (id, title and body clamped to 3 lines) and the loading, empty, error and success states, fetched on the client (`useEffect`) with the response validated by Zod. `/` redirects to `/posts`. Install `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event` and `jsdom` | Tests for the four states. Retry in the error state |
| 5 | `feat/author-filter` | The select synced with `?userId=` (see the filter decisions), with back and forward. An invalid or unknown id is treated as "All". It fetches `/api/users` and the card shows the author name | Tests that the filter changes the list and the URL, that the initial URL applies the filter, the empty state per author, and that a users failure keeps the posts visible. Real back and forward are checked by hand (README checklist) |
| 6 | `feat/delete-dialog` | Native `<dialog>` with `showModal()`, the error inside the dialog and Escape blocked during "Deleting…". After a delete, the focus moves to the next card's Delete button (the previous one for the last card, the filter when no card is left). jsdom has no `<dialog>`, so the tests stub `showModal` and `close`, and the real behavior is checked by hand (README checklist) | Tests for confirm, cancel, Escape, focus returning to the button, and the server error showing. A 404 with `NOT_FOUND` removes the card; a 404 without it shows an error |
| 7 | `feat/resilient-fetch` | Resilience A: timeout and retries for GET, a timeout for DELETE, "Slow connection, still trying…" and an offline indicator | Tests with a fetch that fails or hangs: retries, time budget, and the dialog recovering after a hung DELETE |
| 7.5 | `refactor/posts-view` | Split `PostsView` before step 8 adds to it: a `usePosts` hook (fetch state, reload, remove), the author and URL helpers in their own module, the status text as a pure function and a shared `StateBox` for the empty and error states. No behavior change | The existing component tests pass without changes. Unit tests for `parseUserId` and `listAuthors` |
| 7.6 | `feat/expand-post` | "Show more" / "Show less" on the card body, shown only when the text is clamped, with `aria-expanded` | Tests: the button expands and collapses the body, and it does not appear when the text fits |
| 8a | `feat/offline-cache` | Resilience B, part 1: a `localStorage` cache of the posts and users (a pure module in `lib/`), shown at once and revalidated behind, with the "Last updated" banner and Retry over the saved posts | Tests: data stays visible when the GET fails, a corrupt cache is discarded, the next visit shows the data without a connection, a delete updates the cache |
| 8b | `feat/offline-outbox` | Resilience B, part 2: the delete outbox (a pure module in `lib/`), the "Pending deletion" card with Undo, the sync and the snackbar | Tests: a refetch does not revive a pending post, two syncs never run at once, Undo, how each sync response is handled, the snackbar |
| 8c | `feat/app-shell-sw` | A minimal service worker for the shell (see "Offline shell"): `public/sw.js`, a component that registers it in production and unregisters it in development, `no-cache` headers for `/sw.js` in `next.config.ts`, and a "Try it offline" README section. Time-boxed to half a day; dropped if it does not work cleanly | With `build` and `start`: after one online visit to `/posts`, going offline and reloading shows the shell and the cached posts; `/posts?userId=3` and `/` work too; an online reload gets fresh HTML; `/api/*` never comes from the service worker; development has no service worker. A test for the registration. The offline reload is checked by hand (README checklist) |
| 9 | ~~`test/e2e`~~ | **Dropped on 2026-12-22.** The challenge does not ask for E2E tests and the logic already has 167 tests, so the last day went to the docs. What only the E2E would cover moves to the manual checklist in the README | — |
| 10 | `docs/final-pass` | Accessibility, README with "how to test a bad connection" (block `/api/posts` in DevTools, and open the app offline with `build` and `start`) and the manual checklist that replaces the E2E, review `assumptions.md` and `docs/ai-workflow.md` (linked from the README), clean clone test and public repo | A fresh clone runs with the README alone and CI is green |

Service worker: step 8c, hand-written. It does not replace the cache or the outbox: the service worker delivers the shell, and the app handles the data and the actions. Moving the data cache into the service worker (it loses Zod, "Last updated" and the tests, and does not run in development), an outbox on Background Sync (Chromium only, and it duplicates the state) and Serwist (a new dependency and a lot of magic for one page) were discarded. Next.js `experimental.useOffline` does not apply: it covers soft navigations and Server Actions, not client fetches or the first load.

---

## 6. Step 0.5: AI harness

1. **`.claude/settings.json` (committed)**
   - `permissions.deny`: `git add`, `git commit` and `git push`.
   - **PreToolUse (Bash)** hook, `.claude/hooks/guard-deps.mjs`: blocks adding or removing dependencies with npm, pnpm, yarn or bun (exit 2, "Ask the user before adding or removing a dependency"). Allows `npm install` with no packages and `npm ci`.
   - **PostToolUse (Edit|Write)** hook, `.claude/hooks/check-file.mjs`: runs ESLint on the edited JS/TS file and sends the errors back to Claude.
   - The hooks are plain Node scripts: Node is already required, so they need no `jq` and work on any OS. The dependency rule can be unit tested from step 1.
2. **`CLAUDE.md`**: imports `@AGENTS.md`, adds a *Git workflow* section and lists the rules the hooks enforce.
3. **Skill** `.claude/skills/close-step/SKILL.md`.
4. **Subagent** `.claude/agents/reviewer.md` (read-only): checks the CLAUDE.md conventions, async states, error shape, critical tests and the brief.
5. **`.github/pull_request_template.md`**, with an *AI usage* section.
6. **`docs/ai-workflow.md`**: the loop, a table of advice versus enforcement, and the "Where the AI got it wrong" log.
7. **`docs/plan.md`**: this plan.
8. **`assumptions.md`**: log the committed Claude Code tooling with the reasons.

**Checks:** `npm install axios` is blocked. `git commit` is denied. A lint error in an edit is reported and fixed. The reviewer and `/close-step` produce their output. lint and tsc green.

**Left out:** MCP servers, extra agents, slash commands, and a `Stop` hook that runs the whole suite.

---

## 7. Rejected options

- **Docker:** solves no current problem (the database is a SQLite file) and brings issues with native binaries and volumes.
- **React Query or SWR:** they do not solve the persisted outbox or the rollback.
- **Offline-first with a service worker (C), meaning the data and the outbox in the service worker:** the cache is hard to debug, Background Sync does not exist in Safari or Firefox, and it is overdesign.
- **A post detail route (`/posts/[id]`) or an intercepted modal route:** they need a new endpoint and a new page with its own states, and navigating offline to a route that was not prefetched fails. Expanding the card solves the clamped text with none of that.
- **Optimistic delete:** with the network down, the user must see that the delete did not complete.

---

## 8. Final check

Clone into a new folder, follow only the README and test by hand: filter, delete, cut the network in DevTools and delete offline. CI green.
