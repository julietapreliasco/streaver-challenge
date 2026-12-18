import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { seedDatabase } from "@/prisma/seed-database";
import { GET } from "./route";

// The exact body, so a test fails if a database error ever reaches the client.
const GENERIC_500 = {
  error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
};

beforeEach(async () => {
  await seedDatabase(prisma);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/users", () => {
  it("returns every user with only the public fields, ordered by id", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const users: User[] = await response.json();
    expect(users).toHaveLength(10);
    expect(Object.keys(users[0]).sort()).toEqual(["email", "id", "name", "username"]);
    expect(users.map((user) => user.id)).toEqual(Array.from({ length: 10 }, (_, index) => index + 1));
  });

  it("returns a generic 500 error when the database fails", async () => {
    vi.spyOn(prisma.user, "findMany").mockRejectedValueOnce(new Error("SQLITE_BUSY: database is locked"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual(GENERIC_500);
    expect(log).toHaveBeenCalled();
  });
});
