import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { seedDatabase } from "@/prisma/seed-database";
import { GET } from "./route";

beforeEach(async () => {
  await seedDatabase(prisma);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/posts", () => {
  it("returns every post ordered by id", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    const posts = await response.json();
    expect(posts).toHaveLength(100);
    expect(posts[0]).toEqual({
      id: 1,
      userId: 1,
      title: expect.any(String),
      body: expect.any(String),
    });
    expect(posts.map((post: { id: number }) => post.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
  });

  it("tells the browser not to cache the list", async () => {
    const response = await GET();

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns a generic 500 error when the database fails", async () => {
    vi.spyOn(prisma.post, "findMany").mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: expect.any(String) },
    });
    expect(log).toHaveBeenCalled();
  });
});
