import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONNECTION_ERROR } from "./fetch-json";
import { DELETE_TIMEOUT_ERROR, deletePost, type DeleteResult } from "./posts";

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

    expect(result).toEqual({ ok: false, message: DELETE_TIMEOUT_ERROR });
    await vi.runAllTimersAsync();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not retry a network error", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.reject(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", fetchMock);

    const result = await deletePost(7);

    expect(result).toEqual({ ok: false, message: CONNECTION_ERROR });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
