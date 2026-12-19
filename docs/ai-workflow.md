# AI workflow

This project was built with Claude Code. This page explains how the work was split, which rules the AI follows, which of them are enforced, and where the AI got it wrong.

## The loop

Every step of [the plan](plan.md) follows the same loop, on its own branch and pull request:

1. **Plan.** Claude proposes a short plan for the step and checks the current Next.js and Prisma docs. The developer approves it or changes it.
2. **Build.** Tests first where they apply, then the code. The hooks lint each edit and block unapproved dependencies.
3. **Log.** Every assumption or trade-off goes into [assumptions.md](../assumptions.md) when it is made.
4. **Close.** The `/close-step` skill runs lint, typecheck and tests, checks the docs, and drafts the commits and the PR description.
5. **Review.** The `reviewer` subagent reviews the diff with a clean context. After the PR is open, `/code-review` runs on it.
6. **Commit.** The developer stages, commits and opens the PR. Claude never runs git write commands.
7. **Learn.** If the AI got something wrong, it goes into the log below.

## What lives where

| File | Role |
|---|---|
| [`CLAUDE.md`](../CLAUDE.md) | Stack, conventions and workflow. It imports [`AGENTS.md`](../AGENTS.md), because Claude Code does not read `AGENTS.md` when a `CLAUDE.md` exists |
| [`AGENTS.md`](../AGENTS.md) | Written by Next.js: this version differs from the model's training data, so read the bundled docs first |
| [`.claude/settings.json`](../.claude/settings.json) | Permissions and hooks shared with anyone who clones the repo |
| [`.claude/hooks/`](../.claude/hooks/) | Hook scripts in plain Node, with no dependencies |
| [`.claude/skills/close-step/`](../.claude/skills/close-step/SKILL.md) | The checklist to close a step |
| [`.claude/agents/reviewer.md`](../.claude/agents/reviewer.md) | A reviewer subagent that starts with a clean context |
| [`.github/pull_request_template.md`](../.github/pull_request_template.md) | PR template with an AI usage section |

## Advice versus enforcement

`CLAUDE.md` gives advice: the model usually follows it, but nothing stops it. When breaking a rule is costly, a hook or a permission enforces it.

| Rule | How |
|---|---|
| Ask before adding a dependency | **Enforced.** A `PreToolUse` hook blocks `npm install <pkg>`, `npm uninstall` and the pnpm, yarn and bun equivalents |
| The developer stages and commits | **Enforced.** `permissions.deny` on `git add`, `git commit` and `git push` |
| Code passes lint | **Enforced.** A `PostToolUse` hook runs ESLint on every edited file and sends the errors back to Claude |
| Lint, typecheck and tests pass before a commit | Checked by `/close-step`, and by CI from step 1 |
| Conventions, async states, error shape, accessibility | Advice in `CLAUDE.md`, checked by the `reviewer` subagent |
| Log assumptions, small commits | Advice, checked by `/close-step` and the `reviewer` |

### Limits

- **These are guardrails, not a security boundary.** Permission rules and the dependency hook match command text. They catch the usual mistake, but `git -C . commit` or `sh -c "npm i x"` would get through.
- **The dependency hook does not understand shell quoting.** A command that only mentions `npm add x` inside a string is blocked too. A false positive is cheaper than a missed install.
- **The lint hook cannot undo an edit.** The file is already written when it runs. It reports the errors so Claude fixes them in the next turn.
- **The reviewer is read-only by instruction.** It needs Bash for `git diff`, so the read-only rule lives in its prompt and in the git deny rules, not in its tool list.
- **No typecheck in the hooks.** `tsc` checks the whole project and is too slow to run on every edit. `/close-step` and CI run it.

## What was left out

No MCP servers, extra agents or slash commands, and no `Stop` hook that runs the whole test suite. Each would add setup or slow down every turn without solving a current problem.

## Where the AI got it wrong

Each entry records what the AI proposed, why it was wrong and what changed.

| Step | What the AI proposed | Why it was wrong | What changed |
|---|---|---|---|
| Planning | Remove a post card optimistically as soon as the user confirms the delete | On a bad connection the delete may never reach the server. A user offline would see the post vanish and think the delete worked | The card stays until the server confirms. Offline, it shows "Pending deletion" with Undo |
| 1 | Set `engines` to `>=22.22.2`, as if the test tools had a simple floor | Vitest and jsdom skip the odd Node versions, and jsdom needs 24.15 within Node 24. The range let in versions where the tests fail | `engines` copies the intersection of their ranges: `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0` |
| 1 | Count `tsc` as checking every `.ts` file | `**` in `tsconfig.json` skips dot folders, so the hook test in `.claude/` was never typechecked | `tsconfig.json` includes `.claude/**/*.ts`, and the hook has JSDoc types |
| 1 | Strip redirections such as `2>&1` before splitting a command, with `\S+` as the target | `\S+` also took a separator glued to the target, so `npm ci 2>/dev/null; npm i axios` slipped through. The `reviewer` subagent caught it | The target stops at `;`, `&` or `\|`, and a test covers it |
| 1 | Verify the step with `tsc --noEmit` in the working folder | A `.next` left by `next dev` held the generated route types (`LayoutProps`), so `tsc` passed locally and failed in CI's clean checkout | `npm run typecheck` runs `next typegen` first, and checks run without `.next` before a push |
| 7 | Show "attempt 2 of 3" while the posts retry | The attempt count is an implementation detail: it tells the user neither what to do nor how long to wait, and it breaks if the retry policy changes. The developer questioned it | The status reads "Slow connection, still trying…", with no number |
