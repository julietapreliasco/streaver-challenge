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

describe("GET /api/users", () => {
  it("returns every user with only the public fields", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const users = await response.json();
    expect(users).toHaveLength(10);
    expect(Object.keys(users[0]).sort()).toEqual(["email", "id", "name", "username"]);
  });

  it("returns a generic 500 error when the database fails", async () => {
    vi.spyOn(prisma.user, "findMany").mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: expect.any(String) },
    });
  });
});
