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

// jsdom has no showModal() or close(), so the dialog is stubbed with the part the tests need:
// the open attribute and the close event. Escape is emulated in the tests. The real browser
// behavior (focus trap, inert page, Escape) is covered by the E2E tests.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}
