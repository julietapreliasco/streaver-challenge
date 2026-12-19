import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CONNECTION_ERROR, TIMEOUT_ERROR, fetchJson, type FetchResult } from "./fetch-json";

const Numbers = z.array(z.number());

// "hang" never answers, but rejects when its signal aborts, as a real fetch does.
type Reply = Response | Error | "hang";

function mockFetch(...replies: Reply[]) {
  const fetchMock = vi.fn<typeof fetch>((_input, init) => {
    const reply = replies.shift();
    if (reply === undefined) return Promise.reject(new Error("Unexpected request"));
    if (reply === "hang") {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      });
    }
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function serverError() {
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}

function offline() {
  return new TypeError("Failed to fetch");
}

// Starts the request and records its result, so a test can check it while time moves on.
function start(options?: Parameters<typeof fetchJson>[3]) {
  const tracked: { result?: FetchResult<number[]> } = {};
  void fetchJson("/api/numbers", Numbers, "numbers", options).then((result) => {
    tracked.result = result;
  });
  return tracked;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchJson", () => {
  it("returns the data from the first successful response", async () => {
    const fetchMock = mockFetch(Response.json([1, 2]));

    const tracked = start();
    await vi.runAllTimersAsync();

    expect(tracked.result).toEqual({ ok: true, data: [1, 2] });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("retries after a network error and tells the caller", async () => {
    mockFetch(offline(), Response.json([1]));
    const onRetry = vi.fn();

    const tracked = start({ onRetry });
    await vi.runAllTimersAsync();

    expect(tracked.result).toEqual({ ok: true, data: [1] });
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("waits 1 s, then 2 s, and gives up after three attempts", async () => {
    const fetchMock = mockFetch(offline(), offline(), offline());

    const tracked = start();
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(tracked.result).toEqual({ ok: false, message: CONNECTION_ERROR });
  });

  it("retries a server error and returns its message when every attempt fails", async () => {
    const fetchMock = mockFetch(serverError(), serverError(), serverError());

    const tracked = start();
    await vi.runAllTimersAsync();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(tracked.result).toEqual({ ok: false, message: "Something went wrong. Please try again." });
  });

  it("does not retry a client error", async () => {
    const fetchMock = mockFetch(
      Response.json({ error: { code: "INVALID_ID", message: "Bad id." } }, { status: 400 }),
    );

    const tracked = start();
    await vi.runAllTimersAsync();

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(tracked.result).toEqual({ ok: false, message: "Bad id." });
  });

  it("does not retry a response with the wrong shape", async () => {
    const fetchMock = mockFetch(Response.json({ not: "a list" }));

    const tracked = start();
    await vi.runAllTimersAsync();

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(tracked.result).toMatchObject({ ok: false, message: expect.stringContaining("unexpected") });
  });

  it("aborts a request that hangs for 8 s and retries it", async () => {
    const fetchMock = mockFetch("hang", Response.json([1]));

    const tracked = start();
    await vi.advanceTimersByTimeAsync(7_999);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(tracked.result).toEqual({ ok: true, data: [1] });
  });

  it("gives up within the 20 s budget when every request hangs", async () => {
    // 8 s, a 1 s wait and 8 s more leave 3 s: not enough for a 2 s wait and another attempt.
    const fetchMock = mockFetch("hang", "hang", "hang");

    const tracked = start();
    await vi.advanceTimersByTimeAsync(16_999);
    expect(tracked.result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(tracked.result).toEqual({ ok: false, message: TIMEOUT_ERROR });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("cancels a request in flight when the caller aborts, without retrying", async () => {
    const fetchMock = mockFetch("hang", Response.json([1]));
    const controller = new AbortController();

    const tracked = start({ signal: controller.signal });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    controller.abort();
    await vi.runAllTimersAsync();

    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(tracked.result).toEqual({ ok: false, message: "The request was canceled." });
  });

  it("stops retrying when the caller aborts during a wait", async () => {
    const fetchMock = mockFetch(offline(), Response.json([1]));
    const controller = new AbortController();

    const tracked = start({ signal: controller.signal });
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    await vi.runAllTimersAsync();

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(tracked.result).toEqual({ ok: false, message: "The request was canceled." });
  });
});
