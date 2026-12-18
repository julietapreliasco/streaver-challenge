import { vi } from "vitest";

// connection() only marks a Route Handler as dynamic for the Next.js build, and it throws
// outside a Next.js request. Tests call handlers directly, so it becomes a no-op here.
vi.mock(import("next/server"), async (importOriginal) => ({
  ...(await importOriginal()),
  connection: async () => {},
}));
