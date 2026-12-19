// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Post } from "@/lib/posts";
import { DeleteDialog } from "./delete-dialog";

const POST: Post = { id: 7, userId: 1, title: "A post to delete", body: "Body" };

const HANGS = "hangs";

// Answers the DELETE requests with the given replies in order. HANGS never answers, but
// rejects when its signal aborts, as a real fetch does.
function mockDelete(...replies: (Response | Error | typeof HANGS)[]) {
  const fetchMock = vi.fn<typeof fetch>((_input, init) => {
    const reply = replies.shift();
    if (reply === undefined) return Promise.reject(new Error("Unexpected request"));
    if (reply === HANGS) {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      });
    }
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderDialog() {
  const onCancel = vi.fn();
  const onDeleted = vi.fn();
  render(<DeleteDialog post={POST} onCancel={onCancel} onDeleted={onDeleted} />);
  return { onCancel, onDeleted, dialog: screen.getByRole<HTMLDialogElement>("dialog") };
}

// What a browser does on Escape: keydown, then a cancelable cancel event, then close.
// Each step is skipped when the previous one was prevented.
function pressEscape(dialog: HTMLDialogElement) {
  if (!fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" })) return;
  if (!fireEvent(dialog, new Event("cancel", { cancelable: true }))) return;
  dialog.close();
}

function confirmButton() {
  return screen.getByRole("button", { name: /^(Delete|Deleting…|Try again)$/ });
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("DeleteDialog", () => {
  it("opens as a modal that names the post, with the focus on Cancel", () => {
    const { dialog } = renderDialog();

    expect(dialog.open).toBe(true);
    expect(screen.getByRole("dialog", { name: "Delete this post?" })).toBe(dialog);
    expect(dialog.textContent).toContain("A post to delete");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("closes without deleting when the user cancels", async () => {
    const fetchMock = mockDelete();
    const { dialog, onCancel, onDeleted } = renderDialog();

    await userEvent.setup().click(screen.getByRole("button", { name: "Cancel" }));

    expect(dialog.open).toBe(false);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("closes without deleting on Escape", () => {
    const { dialog, onCancel } = renderDialog();

    pressEscape(dialog);

    expect(dialog.open).toBe(false);
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("deletes the post when the user confirms", async () => {
    const fetchMock = mockDelete(new Response(null, { status: 204 }));
    const { dialog, onCancel, onDeleted } = renderDialog();

    await userEvent.setup().click(confirmButton());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/posts/7",
      expect.objectContaining({ method: "DELETE" }),
    );
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(POST));
    expect(dialog.open).toBe(false);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("blocks Escape, Cancel and a second request while deleting", async () => {
    const fetchMock = mockDelete(HANGS);
    const { dialog, onCancel } = renderDialog();
    const user = userEvent.setup();

    await user.click(confirmButton());
    expect(confirmButton().textContent).toBe("Deleting…");
    expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(true);

    pressEscape(dialog);
    await user.click(confirmButton());

    expect(dialog.open).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("lets the user cancel or try again when the delete times out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // The first request reached the server but its answer was lost: the retry finds no post.
    mockDelete(
      HANGS,
      Response.json({ error: { code: "NOT_FOUND", message: "Post 7 does not exist." } }, { status: 404 }),
    );
    const { dialog, onDeleted } = renderDialog();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    await user.click(confirmButton());
    await act(() => vi.advanceTimersByTimeAsync(8_000));

    expect(screen.getByRole("alert").textContent).toContain("The post may already be deleted");
    expect(confirmButton().textContent).toBe("Try again");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(false);
    expect(dialog.open).toBe(true);

    await user.click(confirmButton());
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(POST));
  });

  it("shows the server error inside the dialog and retries", async () => {
    mockDelete(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
        { status: 500 },
      ),
      new Response(null, { status: 204 }),
    );
    const { dialog, onDeleted } = renderDialog();
    const user = userEvent.setup();

    await user.click(confirmButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't delete the post.");
    expect(alert.textContent).toContain("Something went wrong. Please try again.");
    expect(dialog.open).toBe(true);
    expect(onDeleted).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(POST));
  });

  it("counts a 404 with NOT_FOUND as deleted", async () => {
    mockDelete(
      Response.json({ error: { code: "NOT_FOUND", message: "Post 7 does not exist." } }, { status: 404 }),
    );
    const { onDeleted } = renderDialog();

    await userEvent.setup().click(confirmButton());

    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(POST));
  });

  it("shows an error for a 404 without NOT_FOUND", async () => {
    mockDelete(new Response("<html>Not found</html>", { status: 404 }));
    const { onDeleted } = renderDialog();

    await userEvent.setup().click(confirmButton());

    expect((await screen.findByRole("alert")).textContent).toContain(
      "The server answered with HTTP 404.",
    );
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("shows a connection error when the network fails", async () => {
    mockDelete(new TypeError("Failed to fetch"));
    renderDialog();

    await userEvent.setup().click(confirmButton());

    expect((await screen.findByRole("alert")).textContent).toContain("Can't reach the server.");
    expect(confirmButton().textContent).toBe("Try again");
  });
});
