#!/usr/bin/env node
// PreToolUse hook (Bash): blocks commands that add or remove dependencies.
// CLAUDE.md says "Ask before adding any other dependency"; this hook enforces it.
// Exit 2 blocks the tool call and sends stderr to Claude.
// It is a guardrail, not a security boundary: `sh -c "npm i x"` is not detected.

import { pathToFileURL } from "node:url";

const MANAGERS = new Set(["npm", "pnpm", "yarn", "bun"]);
const ADD = new Set(["install", "i", "in", "add", "a"]);
const REMOVE = new Set(["uninstall", "un", "remove", "rm", "r"]);
// Redirections with their target: `2>&1`, `>&2`, `2>/dev/null`, `> log`, `&> log`, `< in`.
// They go before splitting, or `2>&1` is cut at `&` and the target reads as a package.
// The target stops at a separator, so `2>/dev/null;npm i x` still splits at `;`.
const REDIRECTION = /&>>?\s*[^\s;&|]+|\d*(?:>>?|<)&?\s*[^\s;&|]+/g;

/**
 * Returns the first command segment that adds or removes a dependency, or null.
 * `npm install` and `npm ci` (install from the lockfile) are allowed.
 *
 * @param {string} command
 * @returns {string | null}
 */
export function findDependencyChange(command) {
  const segments = command.replace(REDIRECTION, " ").split(/&&|\|\||[;|&\n]/);

  for (const segment of segments) {
    const tokens = segment.trim().split(/\s+/).filter(Boolean);
    // Skip leading env assignments such as `CI=1 npm install x`.
    while (tokens.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0])) {
      tokens.shift();
    }

    const [manager, subcommand, ...rest] = tokens;
    if (!MANAGERS.has(manager) || subcommand === undefined) continue;

    const hasPackages = rest.some((token) => !token.startsWith("-"));
    if (REMOVE.has(subcommand) || (ADD.has(subcommand) && hasPackages)) {
      return segment.trim();
    }
  }

  return null;
}

async function main() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;

  let command;
  try {
    command = JSON.parse(input).tool_input?.command;
  } catch {
    process.exit(0); // Malformed input: do not get in the way.
  }
  if (typeof command !== "string") process.exit(0);

  const blocked = findDependencyChange(command);
  if (blocked) {
    process.stderr.write(
      `Blocked: "${blocked}". Ask the user before adding or removing a dependency. ` +
        "Explain why it is needed and what the alternative without it is.\n",
    );
    process.exit(2);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
