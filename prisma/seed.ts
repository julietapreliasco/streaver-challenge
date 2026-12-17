import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import posts from "./data/posts.json";
import users from "./data/users.json";
import { parseSnapshot } from "./snapshot";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set. Run the seed with `npm run db:seed`.");
}

const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

async function main() {
  // Validate before touching the database, so bad data never wipes the tables.
  const snapshot = parseSnapshot({ users, posts });

  // Reset to the snapshot in one transaction: running the seed twice gives the same state.
  await prisma.$transaction([
    prisma.post.deleteMany(),
    prisma.user.deleteMany(),
    prisma.user.createMany({ data: snapshot.users }),
    prisma.post.createMany({ data: snapshot.posts }),
  ]);

  console.log(`Seeded ${snapshot.users.length} users and ${snapshot.posts.length} posts.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
