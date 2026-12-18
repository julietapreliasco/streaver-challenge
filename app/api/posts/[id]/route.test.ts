import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Post } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { seedDatabase } from "@/prisma/seed-database";
import { GET as getPosts } from "../route";
import { DELETE } from "./route";

// The exact body, so a test fails if a database error ever reaches the client.
const GENERIC_500 = {
  error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
};

function deletePost(id: string) {
  return DELETE(new Request(`http://localhost/api/posts/${id}`, { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(async () => {
  await seedDatabase(prisma);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DELETE /api/posts/:id", () => {
  it("deletes the post and returns 204 with no body", async () => {
    const response = await deletePost("1");

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(await prisma.post.findUnique({ where: { id: 1 } })).toBeNull();
  });

  it("removes the post from the next GET /api/posts", async () => {
    await deletePost("1");

    const posts: Post[] = await (await getPosts()).json();
    expect(posts).toHaveLength(99);
    expect(posts.some((post) => post.id === 1)).toBe(false);
  });

  it("returns 404 with code NOT_FOUND when the post does not exist", async () => {
    const response = await deletePost("999");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: expect.any(String) },
    });
  });

  it("returns 404 with code NOT_FOUND on a second delete of the same post", async () => {
    await deletePost("1");

    const response = await deletePost("1");

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it.each(["abc", "1.5", "-1", "0", "1e2", "0x10", " 1", "01", "99999999999999999999"])(
    "returns 400 with code INVALID_ID for %j and deletes nothing",
    async (id) => {
      const response = await deletePost(id);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: { code: "INVALID_ID", message: expect.any(String) },
      });
      expect(await prisma.post.count()).toBe(100);
    },
  );

  it("returns a generic 500 error when the database fails", async () => {
    vi.spyOn(prisma.post, "deleteMany").mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await deletePost("1");

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual(GENERIC_500);
    expect(log).toHaveBeenCalled();
  });
});
