import { describe, expect, it } from "vitest";
import { findDependencyChange } from "./guard-deps.mjs";

describe("findDependencyChange", () => {
  it.each([
    "npm install axios",
    "npm i axios",
    "npm install -D vitest",
    "npm add zod",
    "pnpm add -D vitest",
    "yarn add react-query",
    "bun add hono",
  ])("blocks adding a dependency: %s", (command) => {
    expect(findDependencyChange(command)).toBe(command);
  });

  it.each([
    "npm uninstall zod",
    "npm rm zod",
    "pnpm remove zod",
    "yarn remove zod",
    "bun remove zod",
  ])("blocks removing a dependency: %s", (command) => {
    expect(findDependencyChange(command)).toBe(command);
  });

  it.each([
    "npm install",
    "npm i",
    "npm ci",
    "npm install --frozen-lockfile",
    "npm run lint",
    "npm test",
    "npx tsc --noEmit",
    "git status",
  ])("allows commands that do not change dependencies: %s", (command) => {
    expect(findDependencyChange(command)).toBeNull();
  });

  it("returns the offending segment of a chained command", () => {
    expect(findDependencyChange("npm run lint && npm i axios")).toBe(
      "npm i axios",
    );
    expect(findDependencyChange("npm ci; yarn add zod")).toBe("yarn add zod");
    expect(findDependencyChange("cd app || pnpm add x")).toBe("pnpm add x");
  });

  it("skips leading environment variable assignments", () => {
    expect(findDependencyChange("CI=1 npm install axios")).toBe(
      "CI=1 npm install axios",
    );
    expect(findDependencyChange("CI=1 npm ci")).toBeNull();
  });

  it.each([
    "npm install 2>&1",
    "npm ci 2>/dev/null",
    "npm install > install.log",
    "npm install &> install.log",
    "npm install >&2",
  ])("does not read a redirection as a package: %s", (command) => {
    expect(findDependencyChange(command)).toBeNull();
  });

  it("still blocks a package followed by a redirection", () => {
    expect(findDependencyChange("npm install axios 2>&1")).toBe(
      "npm install axios",
    );
    expect(findDependencyChange("npm i axios > log && npm test")).toBe(
      "npm i axios",
    );
  });

  it("keeps a separator glued to a redirection target", () => {
    expect(findDependencyChange("npm ci 2>/dev/null; npm i axios")).toBe(
      "npm i axios",
    );
    expect(findDependencyChange("npm test 2>&1&&npm i axios")).toBe(
      "npm i axios",
    );
  });
});
