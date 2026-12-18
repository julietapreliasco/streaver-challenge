import { connection } from "next/server";
import { internalError, NO_STORE } from "@/lib/api";
import { prisma } from "@/lib/db";

export async function GET() {
  // better-sqlite3 is synchronous, so without this the query runs at build time
  // and the response is frozen with that data (Cache Components prerendering).
  await connection();

  try {
    const posts = await prisma.post.findMany({ orderBy: { id: "asc" } });
    return Response.json(posts, { headers: NO_STORE });
  } catch (error) {
    return internalError(error);
  }
}
