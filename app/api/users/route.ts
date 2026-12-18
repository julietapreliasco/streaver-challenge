import { connection } from "next/server";
import { internalError, NO_STORE } from "@/lib/api";
import { prisma } from "@/lib/db";

export async function GET() {
  // better-sqlite3 is synchronous, so without this the query runs at build time
  // and the response is frozen with that data (Cache Components prerendering).
  await connection();

  try {
    // An explicit select, so a column added later is not exposed by accident.
    const users = await prisma.user.findMany({
      select: { id: true, name: true, username: true, email: true },
      orderBy: { id: "asc" },
    });
    return Response.json(users, { headers: NO_STORE });
  } catch (error) {
    return internalError(error);
  }
}
