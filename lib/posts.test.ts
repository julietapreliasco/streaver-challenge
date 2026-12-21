import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deletePost, type DeleteResult } from "./posts";

// Never answers, but rejects when its signal aborts, as a real fetch does.
function hangingFetch() {
  const fetchMock = vi.fn<typeof fetch>(
    (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("deletePost", () => {
  it("gives up after 8 s with a single request", async () => {
    const fetchMock = hangingFetch();
    let result: DeleteResult | undefined;

    void deletePost(7).then((value) => {
      result = value;
    });
    await vi.advanceTimersByTimeAsync(7_999);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(result).toEqual({ status: "unreachable" });
    await vi.runAllTimersAsync();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not retry a network error", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.reject(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", fetchMock);

    const result = await deletePost(7);

    expect(result).toEqual({ status: "unreachable" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([
    ["a 204", new Response(null, { status: 204 }), { status: "deleted" }],
    [
      "a 404 with NOT_FOUND",
      Response.json({ error: { code: "NOT_FOUND", message: "Post 7 does not exist." } }, { status: 404 }),
      { status: "deleted" },
    ],
    [
      "a 404 without NOT_FOUND",
      new Response("<html>Not found</html>", { status: 404 }),
      { status: "rejected", message: "The server answered with HTTP 404." },
    ],
    [
      "a 400",
      Response.json({ error: { code: "INVALID_ID", message: "Invalid id." } }, { status: 400 }),
      { status: "rejected", message: "Invalid id." },
    ],
    [
      "a 500",
      Response.json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } }, { status: 500 }),
      { status: "failed", message: "Something went wrong." },
    ],
  ])("classifies %s", async (_name, response, expected) => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => response));

    expect(await deletePost(7)).toEqual(expected);
  });
});
