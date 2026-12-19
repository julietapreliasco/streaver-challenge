// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { readCache, writeCache } from "./cache";

const KEY = "test:numbers";
const Numbers = z.array(z.number());

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cache", () => {
  it("reads back what it wrote, with the time it was saved", () => {
    expect(writeCache(KEY, [1, 2], 1_000)).toBe(true);

    expect(readCache(KEY, Numbers)).toEqual({ data: [1, 2], savedAt: 1_000 });
  });

  it("returns null when nothing was saved", () => {
    expect(readCache(KEY, Numbers)).toBeNull();
  });

  it.each([
    ["invalid JSON", "{not json"],
    ["a value with the wrong shape", JSON.stringify({ version: 1, savedAt: 1, data: ["a"] })],
    ["an entry from another version", JSON.stringify({ version: 0, savedAt: 1, data: [1] })],
    ["a value without the envelope", JSON.stringify([1, 2])],
  ])("discards %s", (_name, raw) => {
    localStorage.setItem(KEY, raw);

    expect(readCache(KEY, Numbers)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("reports a write the browser refuses instead of throwing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });

    expect(writeCache(KEY, [1])).toBe(false);
  });

  it("returns null when the browser blocks storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });

    expect(readCache(KEY, Numbers)).toBeNull();
  });
});
