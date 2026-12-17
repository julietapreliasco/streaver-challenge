import { describe, expect, it } from "vitest";
import posts from "./data/posts.json";
import users from "./data/users.json";
import { parseSnapshot } from "./snapshot";

const user = { id: 1, name: "Leanne Graham", username: "Bret", email: "leanne@example.com" };
const post = { id: 1, userId: 1, title: "A title", body: "A body" };

describe("parseSnapshot", () => {
  it("accepts the committed snapshot", () => {
    const snapshot = parseSnapshot({ users, posts });

    expect(snapshot.users).toHaveLength(10);
    expect(snapshot.posts).toHaveLength(100);
  });

  it("keeps only the user fields the app stores", () => {
    const snapshot = parseSnapshot({ users: [{ ...user, phone: "555" }], posts: [] });

    expect(snapshot.users[0]).toEqual(user);
  });

  it("rejects a post whose author is not in the snapshot", () => {
    expect(() => parseSnapshot({ users: [user], posts: [{ ...post, userId: 99 }] })).toThrow(
      /missing user 99/,
    );
  });

  it("rejects a post with a missing field", () => {
    const postWithoutTitle = { id: 1, userId: 1, body: "A body" };

    expect(() => parseSnapshot({ users: [user], posts: [postWithoutTitle] })).toThrow();
  });
});
