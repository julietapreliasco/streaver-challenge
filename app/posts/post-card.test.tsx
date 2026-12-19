// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Post } from "@/lib/posts";
import { PostCard } from "./post-card";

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

function renderCard() {
  render(<PostCard post={POST} authorName="Leanne Graham" onDelete={() => {}} />);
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
});
