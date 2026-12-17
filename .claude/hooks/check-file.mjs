#!/usr/bin/env node
// PostToolUse hook (Edit|Write): runs ESLint on the edited file.
// The file is already written, so exit 2 does not undo the edit: it sends the
// lint errors to Claude through stderr so it fixes them right away.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const LINTED = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

let input = "";
for await (const chunk of process.stdin) input += chunk;

let filePath;
try {
  filePath = JSON.parse(input).tool_input?.file_path;
} catch {
  process.exit(0);
}
if (typeof filePath !== "string" || !LINTED.has(path.extname(filePath))) {
  process.exit(0);
}

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const eslintBin = path.join(projectDir, "node_modules", "eslint", "bin", "eslint.js");
if (!existsSync(filePath) || !existsSync(eslintBin)) process.exit(0);

const result = spawnSync(
  process.execPath,
  [eslintBin, "--no-warn-ignored", filePath],
  { cwd: projectDir, encoding: "utf8" },
);

if (result.status !== 0) {
  process.stderr.write(
    `ESLint found problems in ${path.relative(projectDir, filePath)}. Fix them:\n` +
      (result.stdout || result.stderr),
  );
  process.exit(2);
}
