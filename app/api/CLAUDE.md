# API (Route Handlers)

Next.js 16 Route Handlers. Check `node_modules/next/dist/docs/` before using a Next.js API.

## Endpoints
- `GET /api/posts`: every post, ordered by id. 200 with a bare array.
- `GET /api/users`: every user (`id`, `name`, `username`, `email`), ordered by id. 200 with a bare array.
- `DELETE /api/posts/:id`: 204 with no body. 400 `INVALID_ID`, 404 `NOT_FOUND`.

## Rules
- Success returns the data itself. Errors always return `{ error: { code, message } }` through `jsonError` in `lib/api.ts`. Add new codes to `ApiErrorCode`.
- Wrap database work in `try`/`catch` and return `internalError(error)`: it logs the real error and sends a generic 500, so Prisma details never reach the client.
- Validate path params and bodies with Zod before touching the database. Ids are strict digits (`^[1-9]\d*$`), never `Number()` or `z.coerce`, which accept `1e2` and `0x10`.
- Every `GET` that reads the database calls `await connection()` first. Cache Components prerenders `GET` handlers at build time, and better-sqlite3 is synchronous, so without it the response is frozen with the build-time data. After a change, check that `npm run build` lists the route as `ƒ (Dynamic)`.
- `GET` responses send `Cache-Control: no-store` (`NO_STORE`). The offline cache lives in the client.
- Import the client from `@/lib/db`, never create a new `PrismaClient` in a route.
- A 404 with `code: "NOT_FOUND"` means the post is gone, and the client treats it as a successful delete. Use that code only for that case: a wrong URL returns Next.js's HTML 404 with no code.

## Tests
- Integration tests sit next to each route (`route.test.ts`) and call the handler directly against `prisma/test.db`. Vitest recreates it from the migrations on every run, and each file reseeds it in `beforeEach` with `seedDatabase`.
- Do not mock Prisma. For a 500, `vi.spyOn` the one delegate method that should fail.
- `vitest.setup.mts` turns `connection()` into a no-op, because it throws outside a Next.js request.
