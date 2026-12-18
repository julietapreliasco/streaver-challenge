import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";

const TEST_DATABASE_FILE = "prisma/test.db";
export const TEST_DATABASE_URL = `file:./${TEST_DATABASE_FILE}`;

// Recreate the test database from the committed migrations before the run,
// so the tests use the same schema as the app. Each test file seeds its own data.
export default function setup() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`${TEST_DATABASE_FILE}${suffix}`, { force: true });
  }

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "pipe",
  });
}
