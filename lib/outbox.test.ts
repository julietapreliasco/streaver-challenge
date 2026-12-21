// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OUTBOX_KEY, readOutbox, summarizeSync, syncOutbox, writeOutbox } from "./outbox";
import type { DeleteResult } from "./posts";

const DELETED: DeleteResult = { status: "deleted" };
const UNREACHABLE: DeleteResult = { status: "unreachable" };
const REJECTED: DeleteResult = { status: "rejected", message: "Invalid id." };
const FAILED: DeleteResult = { status: "failed", message: "Something went wrong." };

beforeEach(() => {
  localStorage.clear();
});

describe("readOutbox", () => {
  it("reads back the saved queue", () => {
    writeOutbox([3, 1]);
    expect(readOutbox()).toEqual([3, 1]);
  });

  it("discards a corrupt queue", () => {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify({ version: 1, savedAt: 1, data: ["x"] }));
    expect(readOutbox()).toEqual([]);
    expect(localStorage.getItem(OUTBOX_KEY)).toBeNull();
  });
});

describe("syncOutbox", () => {
  it("sends every queued delete in order and reports each result", async () => {
    const send = vi.fn(async (id: number) => (id === 2 ? FAILED : DELETED));
    const onResult = vi.fn();

    await syncOutbox(() => [1, 2, 3], send, onResult);

    expect(send.mock.calls).toEqual([[1], [2], [3]]);
    expect(onResult.mock.calls).toEqual([
      [1, DELETED],
      [2, FAILED],
      [3, DELETED],
    ]);
  });

  it("stops at the first delete with no answer", async () => {
    const send = vi.fn(async (id: number) => (id === 2 ? UNREACHABLE : DELETED));

    await syncOutbox(() => [1, 2, 3], send, () => {});

    expect(send.mock.calls).toEqual([[1], [2]]);
  });

  it("skips a delete undone and sends one queued while it runs", async () => {
    let queue = [1, 2];
    const send = vi.fn(async (id: number) => {
      // While the first delete is in flight, the user undoes 2 and queues 4.
      if (id === 1) queue = [4];
      return DELETED;
    });

    await syncOutbox(() => queue, send, () => {});

    expect(send.mock.calls).toEqual([[1], [4]]);
  });

  it("sends each id once, even if it stays in the queue", async () => {
    const send = vi.fn(async () => FAILED);

    await syncOutbox(() => [1], send, () => {});

    expect(send).toHaveBeenCalledOnce();
  });
});

describe("summarizeSync", () => {
  it("counts the deleted posts", () => {
    expect(summarizeSync([DELETED])).toBe("Deleted 1 pending post.");
    expect(summarizeSync([DELETED, DELETED, UNREACHABLE])).toBe("Deleted 2 pending posts.");
  });

  it("explains each kind of failure", () => {
    expect(summarizeSync([DELETED, REJECTED, FAILED, FAILED])).toBe(
      "Deleted 1 pending post. The server refused to delete 1 post, so it is back in the list. " +
        "Couldn't delete 2 posts because of a server error. Use Retry on the card.",
    );
  });

  it("says nothing when every delete is still waiting", () => {
    expect(summarizeSync([UNREACHABLE])).toBeNull();
    expect(summarizeSync([])).toBeNull();
  });
});
