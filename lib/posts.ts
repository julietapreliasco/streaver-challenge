import { z } from "zod";
import {
  ApiErrorSchema,
  apiErrorMessage,
  fetchJson,
  fetchWithTimeout,
  noResponseMessage,
  type FetchOptions,
} from "./fetch-json";

export const PostSchema = z.object({
  id: z.int().positive(),
  userId: z.int().positive(),
  title: z.string(),
  body: z.string(),
});

export type Post = z.infer<typeof PostSchema>;

export const PostListSchema = z.array(PostSchema);

// The localStorage key of the last list of posts, read when the page opens.
export const POSTS_CACHE_KEY = "streaver:posts";

export function fetchPosts(options?: FetchOptions) {
  return fetchJson("/api/posts", PostListSchema, "posts", options);
}

export type DeleteResult = { ok: true } | { ok: false; message: string };

// The post may be gone even though no answer arrived, so the message says trying again is safe.
export const DELETE_TIMEOUT_ERROR =
  "The server took too long to answer. The post may already be deleted; trying again is safe.";

// A single attempt with a timeout: the user is waiting in the dialog and chooses whether to
// try again. A 404 with NOT_FOUND counts as deleted: the post is gone, for example because the
// response to an earlier attempt was lost. Any other 404 (such as a wrong URL) is an error,
// so a bug never looks like a successful delete.
export async function deletePost(id: number): Promise<DeleteResult> {
  const outcome = await fetchWithTimeout(`/api/posts/${id}`, { method: "DELETE" });
  if (outcome.kind === "timeout") return { ok: false, message: DELETE_TIMEOUT_ERROR };
  if (outcome.kind !== "response") return { ok: false, message: noResponseMessage(outcome.kind) };
  if (outcome.ok) return { ok: true };

  const apiError = ApiErrorSchema.safeParse(outcome.body);
  if (outcome.status === 404 && apiError.success && apiError.data.error.code === "NOT_FOUND") {
    return { ok: true };
  }
  return {
    ok: false,
    message: apiErrorMessage(outcome.body, `The server answered with HTTP ${outcome.status}.`),
  };
}
