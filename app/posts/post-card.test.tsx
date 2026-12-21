// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Post } from "@/lib/posts";
import { PostCard } from "./post-card";
import type { DeleteState } from "./use-outbox";

const POST: Post = {
  id: 1,
  userId: 1,
  title: "A post",
  body: "A body long enough to need more than three lines on a narrow card.",
};

// jsdom has no layout, so the test decides whether the body overflows its 3-line clamp.
function bodyHeights({ scroll, client }: { scroll: number; client: number }) {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(scroll);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(client);
}

function renderCard(deleteState: DeleteState | null = null) {
  const onUndo = vi.fn();
  const onRetry = vi.fn();
  render(
    <PostCard
      post={POST}
      authorName="Leanne Graham"
      deleteState={deleteState}
      onDelete={() => {}}
      onUndo={onUndo}
      onRetry={onRetry}
    />,
  );
  return { onUndo, onRetry };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PostCard", () => {
  it("expands and collapses a clamped body", async () => {
    const user = userEvent.setup();
    bodyHeights({ scroll: 120, client: 63 });
    renderCard();

    const button = screen.getByRole("button", { name: "Show more: A post" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    const body = document.getElementById(button.getAttribute("aria-controls") ?? "");
    expect(body?.textContent).toBe(POST.body);

    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.textContent).toBe("Show less: A post");

    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.textContent).toBe("Show more: A post");
  });

  it("shows no button when the body fits", () => {
    bodyHeights({ scroll: 42, client: 42 });
    renderCard();

    expect(screen.getByText(POST.body)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /show (more|less)/i })).toBeNull();
  });

  describe("delete status", () => {
    it("swaps the Delete button for Undo while the delete waits", async () => {
      const { onUndo } = renderCard("pending");

      expect(screen.getByText("Pending deletion")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Delete post: A post" })).toBeNull();
      await userEvent.setup().click(screen.getByRole("button", { name: "Undo delete: A post" }));
      expect(onUndo).toHaveBeenCalledWith(POST);
    });

    it("blocks Undo while the request is in flight", async () => {
      const { onUndo } = renderCard("sending");

      const undo = screen.getByRole("button", { name: "Undo delete: A post" });
      expect(undo.getAttribute("aria-disabled")).toBe("true");
      expect(screen.getByText(/syncing…/)).toBeDefined();
      await userEvent.setup().click(undo);
      expect(onUndo).not.toHaveBeenCalled();
    });

    it("offers Retry and Undo after a server error", async () => {
      const { onRetry, onUndo } = renderCard("failed");
      const user = userEvent.setup();

      expect(screen.getByText("Couldn't delete")).toBeDefined();
      await user.click(screen.getByRole("button", { name: "Retry delete: A post" }));
      expect(onRetry).toHaveBeenCalledWith(POST);
      await user.click(screen.getByRole("button", { name: "Undo delete: A post" }));
      expect(onUndo).toHaveBeenCalledWith(POST);
    });
  });
});
