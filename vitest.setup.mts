import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Testing Library only cleans up on its own when Vitest globals are on. They are off here.
afterEach(() => {
  cleanup();
});

// connection() only marks a Route Handler as dynamic for the Next.js build, and it throws
// outside a Next.js request. Tests call handlers directly, so it becomes a no-op here.
vi.mock(import("next/server"), async (importOriginal) => ({
  ...(await importOriginal()),
  connection: async () => {},
}));
