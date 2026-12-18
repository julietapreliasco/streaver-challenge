import type { PrismaClient } from "../generated/prisma/client";
import posts from "./data/posts.json";
import users from "./data/users.json";
import { parseSnapshot, type Snapshot } from "./snapshot";

// Shared by the seed script and the integration tests, so both start from the same data.
export async function seedDatabase(prisma: PrismaClient): Promise<Snapshot> {
  // Validate before touching the database, so bad data never wipes the tables.
  const snapshot = parseSnapshot({ users, posts });

  // Reset to the snapshot in one transaction: running the seed twice gives the same state.
  await prisma.$transaction([
    prisma.post.deleteMany(),
    prisma.user.deleteMany(),
    prisma.user.createMany({ data: snapshot.users }),
    prisma.post.createMany({ data: snapshot.posts }),
  ]);

  return snapshot;
}
