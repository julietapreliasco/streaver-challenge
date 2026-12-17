---
name: close-step
description: Closes the current plan step. Runs lint, typecheck and tests, checks that assumptions and docs are up to date, and drafts the commit messages and the pull request description. Use only when the user asks to close a step.
disable-model-invocation: true
---

# Close the current step

Current branch: !`git branch --show-current`

Uncommitted changes:
!`git status --short`

Changes on this branch compared with main:
!`git diff --stat main...HEAD`

Follow these steps in order. Never run `git add`, `git commit` or `git push`.

## 1. Checks

Run `npm run lint` and `npx tsc --noEmit`. Run `npm test` if `package.json` has a `test` script.
If any check fails, stop: report the failure and fix it with the user. Do not draft commits for a red step.

## 2. Plan

Read the step's row in `docs/plan.md` (match the branch name). Compare its "done when" column with the diff and list anything missing.

## 3. Assumptions and docs

- Read the full diff: `git diff main...HEAD` plus the uncommitted changes.
- List every decision or trade-off in the diff that `assumptions.md` does not log. Propose the missing entries and write them once the user agrees.
- If the diff adds an npm script, check that `README.md` and the Commands section of `CLAUDE.md` list it.

## 4. Commits

Group the uncommitted changes into small, coherent commits. For each one give:
- the files to stage
- the message: `type: imperative summary` (Conventional Commits, no scope)

If a file belongs to more than one commit, say which hunks go where.

## 5. Pull request

Draft the title and the body following `.github/pull_request_template.md`. Fill in the AI usage section with what Claude did, and leave the user to add what they changed or rejected.

## 6. Next

Remind the user to:
1. Run the `reviewer` subagent on the diff before committing.
2. Add an entry to the log in `docs/ai-workflow.md` if the AI got something wrong in this step.
