import { z } from "zod";
import { ApiErrorSchema, CONNECTION_ERROR, fetchJson } from "./fetch-json";

export const PostSchema = z.object({
  id: z.int().positive(),
  userId: z.int().positive(),
  title: z.string(),
  body: z.string(),
});

export type Post = z.infer<typeof PostSchema>;

export function fetchPosts() {
  return fetchJson("/api/posts", z.array(PostSchema), "posts");
}

export type DeleteResult = { ok: true } | { ok: false; message: string };

// A 404 with NOT_FOUND counts as deleted: the post is gone, for example because the
// response to an earlier attempt was lost. Any other 404 (such as a wrong URL) is an error,
// so a bug never looks like a successful delete.
export async function deletePost(id: number): Promise<DeleteResult> {
  let response: Response;
  try {
    response = await fetch(`/api/posts/${id}`, { method: "DELETE" });
  } catch {
    return { ok: false, message: CONNECTION_ERROR };
  }
  if (response.ok) return { ok: true };

  const body: unknown = await response.json().catch(() => null);
  const apiError = ApiErrorSchema.safeParse(body);
  if (response.status === 404 && apiError.success && apiError.data.error.code === "NOT_FOUND") {
    return { ok: true };
  }
  return {
    ok: false,
    message: apiError.success
      ? apiError.data.error.message
      : `The server answered with HTTP ${response.status}.`,
  };
}
