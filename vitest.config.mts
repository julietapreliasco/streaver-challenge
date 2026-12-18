import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./vitest.global-setup.mjs";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    globalSetup: ["./vitest.global-setup.mts"],
    setupFiles: ["./vitest.setup.mts"],
    // Integration tests run against a real SQLite file, never prisma/dev.db.
    env: { DATABASE_URL: TEST_DATABASE_URL },
    // Test files share that one database, so they run one at a time.
    fileParallelism: false,
  },
});
