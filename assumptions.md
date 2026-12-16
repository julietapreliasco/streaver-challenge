# Assumptions

Assumptions and trade-offs made during development, with the reason for each.

## Setup

- **Next.js 16 with the App Router.** It is the current default from `create-next-app`, and the challenge only asks for Next.js.
- **Node.js 20.9 or later.** It is the minimum version Next.js 16 requires (`engines` field in its `package.json`).
- **Tailwind CSS for styling.** The challenge suggests it for the card UI, and it ships with `create-next-app`.
- **Zod for input validation.** It validates API inputs at runtime and gives TypeScript types from the same schema.
- **The README lists only commands that already exist.** A fresh clone must run with the README steps alone, so new commands are added when they are created.
