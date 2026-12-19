import { describe, expect, it } from "vitest";
import { listAuthors, parseUserId } from "./authors";

describe("parseUserId", () => {
  it("reads a positive integer", () => {
    expect(parseUserId("3")).toBe(3);
    expect(parseUserId("10")).toBe(10);
  });

  it.each([null, "", "0", "03", "-1", "1.5", "1e2", "0x10", " 1", "abc"])(
    "treats %j as All",
    (value) => {
      expect(parseUserId(value)).toBeNull();
    },
  );
});

describe("listAuthors", () => {
  it("names each author from the users, sorted by id", () => {
    const users = [
      { id: 2, name: "Ervin Howell" },
      { id: 1, name: "Leanne Graham" },
    ];
    expect(listAuthors([1, 2, 2, 1], users)).toEqual([
      { id: 1, name: "Leanne Graham" },
      { id: 2, name: "Ervin Howell" },
    ]);
  });

  it("names an author with no user as User N", () => {
    expect(listAuthors([3, 1], [{ id: 1, name: "Leanne Graham" }])).toEqual([
      { id: 1, name: "Leanne Graham" },
      { id: 3, name: "User 3" },
    ]);
  });

  it("keeps a user with no posts, so the filter can show their empty state", () => {
    expect(listAuthors([], [{ id: 4, name: "Patricia Lebsack" }])).toEqual([
      { id: 4, name: "Patricia Lebsack" },
    ]);
  });
});
