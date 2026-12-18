import { z } from "zod";
import { internalError, jsonError } from "@/lib/api";
import { prisma } from "@/lib/db";

// Digits only, no leading zero: rejects "1e2", "0x10" and " 1", which Number() or z.coerce accept.
// z.int() then rejects ids past Number.MAX_SAFE_INTEGER.
const postIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int());

export async function DELETE(_request: Request, ctx: RouteContext<"/api/posts/[id]">) {
  const parsed = postIdSchema.safeParse((await ctx.params).id);
  if (!parsed.success) {
    return jsonError(400, "INVALID_ID", "The post id must be a positive integer.");
  }

  try {
    // deleteMany reports how many rows it removed, so a missing post is a 404
    // without a separate lookup or matching Prisma error codes.
    const { count } = await prisma.post.deleteMany({ where: { id: parsed.data } });
    if (count === 0) {
      return jsonError(404, "NOT_FOUND", `Post ${parsed.data} does not exist.`);
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    return internalError(error);
  }
}
