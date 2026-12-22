# Assumptions

Assumptions and trade-offs made during development, with the reason for each.

## Setup

- **Next.js 16 with the App Router.** It is the current `create-next-app` default, and the challenge only asks for Next.js.
- **Node 22 or later (exact range in `engines`).** The test tools set the minimum, not Next.js.
- **Tailwind CSS for styling.** The challenge suggests it for the card UI, and it ships with `create-next-app`.
- **Zod for input validation.** One schema validates API inputs at runtime and gives the TypeScript types.
- **`experimental.agentFeedback` is off.** It makes `next dev` write unrelated agent instructions into `AGENTS.md`.
- **`cacheComponents` and `partialPrefetching` stay on.** They are the `create-next-app` defaults, the docs pair them, and both become the default in the next major.
- **Dependencies and config are added when a requirement needs them.**

## Testing and CI

- **Vitest is the test runner.** Next.js documents it, it runs TypeScript and ESM without setup, and its fake timers cover the timeout and retry tests.
- **`npm test` runs `vitest run`.** CI and `/close-step` need a run that exits; `npm run test:watch` is for local development.
- **One CI job runs lint, typecheck, tests and build in order.** The project is small, so parallel jobs would add setup without saving time.

## AI tooling

- **Claude Code tooling is committed.** Settings, hooks, the `close-step` skill and the `reviewer` subagent are part of how the project is built, so a clone gets the same rules. Personal settings stay out of git.
- **Hooks and permissions are guardrails, not a security boundary.** They match command text, so they catch the usual mistake but not a deliberate bypass.

Details and limits are in [docs/ai-workflow.md](docs/ai-workflow.md).

## Database

- **The seed reads a committed snapshot of the JSONPlaceholder data.** It works without network access and every clone gets the same data. If JSONPlaceholder changes, the snapshot does not follow.
- **Deletes are real, and `npm run db:seed` restores the data.** The seed resets both tables to the snapshot, so running it twice gives the same state.
- **Users keep only `id`, `name`, `username` and `email`.** The app does not use address, phone, website or company.
- **Prisma is pinned to 7.10.1.** The npm `latest` tag of `prisma` points to a v8 release candidate.

## API

- **Route Handlers that the client calls with fetch.** A client-side fetch is what lets the UI keep data visible, retry and queue deletes offline.
- **Deleting a post that does not exist returns 404 with `code: "NOT_FOUND"`, and the client counts it as deleted.** On a bad connection the response to an earlier attempt may have been lost.
- **The `GET` handlers call `connection()`.** Without it, Next.js prerendered them at build time (better-sqlite3 is synchronous), so deletes never showed in production.

## Posts page

- **`/` redirects to `/posts` with a 307.** The app has one page, and a temporary redirect is not cached forever by browsers.
- **No pagination.** The brief asks for all the posts, and there are 100. If the list grew, the next step would be cursor pagination with the filter on the server.
- **The posts load in a `useEffect`, not with Suspense.** Suspense shows the fallback again on every refetch, which would hide loaded data on a bad connection.
- **The client validates the API response with Zod.** A response with the wrong shape shows the error state instead of breaking a card.
- **The card body expands in place, with no detail route.** The body is clamped to 3 lines, and "Show more" appears only when the text is cut. It works offline and needs no new endpoint; a `/posts/[id]` route would fail offline when it was not prefetched.

## Author filter

- **The filter runs on the client over the full list.** One cached list covers every author, so filtering works offline. The API has no `?userId=` parameter, since nothing needs it yet.
- **The filter changes the URL with `history.pushState`, not `router.push`.** `router.push` asks the server for the page, so filtering would fail offline; `pushState` needs no network, and back and forward still work.
- **The posts do not wait for the users.** The brief asks to list the posts and filter them by `userId`, and the posts alone cover both. If `/api/users` fails, the author shows as "User N".
- **An invalid or unknown `userId` shows all posts.** A broken link still shows the posts instead of an empty page.

## Post deletion

- **A deleted post is removed from the loaded list, without fetching the list again.** On a bad connection a second request could fail and hide the posts.

## Unstable connections

- **A GET retries a network error, a timeout or a 5xx, up to three attempts within 20 s.** A bad connection often hangs or drops a request; a 4xx would fail the same way again.
- **A delete from the dialog is a single attempt with a timeout.** A server error stays in the dialog, where the user is waiting and chooses whether to try again. No answer (no network or a timeout) closes the dialog and queues the delete, since sending it again is safe: a 404 with `NOT_FOUND` counts as deleted.
- **The last posts and users are saved in `localStorage` and shown at once, while the posts are fetched again.** On a bad connection the user reads right away instead of waiting up to 20 s; the status says "Updating…", and if the request fails the posts stay with "Last updated" and Retry. The trade-off: the cache never expires, so a post deleted by someone else shows until the refresh answers, up to 20 s, or until a later refresh succeeds when it fails; the banner then says how old the posts are.
- **A cached value that fails validation is discarded.** A corrupt entry, or one saved by an older version of the app, must never break the page; it only costs one load from the server.
- **A hand-written service worker caches the page, not the data, so the app opens with no connection.** It serves the cached `/posts` when the network fails or takes over 4 s; `/api/*` never goes through it, so the data stays in the `localStorage` cache and the outbox. It needs one online visit first and runs only in a production build. Serwist was not used: a new dependency for one page.
- **A queued delete waits in an outbox in `localStorage`, and the card shows "Pending deletion" with Undo.** The card never disappears until the server confirms, and a reload does not lose the delete.
- **During a sync, a 4xx drops the queued delete and a 5xx shows Retry on the card.** A 4xx would fail again, and retrying a 5xx forever in the background would hide the problem.
- **The outbox is not coordinated between tabs.** The last tab to write wins; coordinating tabs is more than the brief needs.
