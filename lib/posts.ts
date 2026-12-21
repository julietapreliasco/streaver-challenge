import { z } from "zod";
import {
  ApiErrorSchema,
  apiErrorMessage,
  fetchJson,
  fetchWithTimeout,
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

// How a delete ended:
// - deleted: the server confirmed it, or answered 404 with NOT_FOUND.
// - unreachable: no answer (no network or a timeout). The post may or may not be gone, and
//   sending the delete again is safe, so it can wait in the outbox.
// - rejected: a 4xx. Sending it again would fail the same way.
// - failed: a 5xx or any other error answer. Trying again later may work.
export type DeleteResult =
  | { status: "deleted" }
  | { status: "unreachable" }
  | { status: "rejected"; message: string }
  | { status: "failed"; message: string };

// A single attempt with a timeout: the user is waiting in the dialog. A 404 with NOT_FOUND
// counts as deleted: the post is gone, for example because the response to an earlier attempt
// was lost. Any other 404 (such as a wrong URL) is rejected, so a bug never looks like a
// successful delete.
export async function deletePost(id: number): Promise<DeleteResult> {
  const outcome = await fetchWithTimeout(`/api/posts/${id}`, { method: "DELETE" });
  if (outcome.kind !== "response") return { status: "unreachable" };
  if (outcome.ok) return { status: "deleted" };

  const apiError = ApiErrorSchema.safeParse(outcome.body);
  if (outcome.status === 404 && apiError.success && apiError.data.error.code === "NOT_FOUND") {
    return { status: "deleted" };
  }
  const message = apiErrorMessage(outcome.body, `The server answered with HTTP ${outcome.status}.`);
  const client = outcome.status >= 400 && outcome.status < 500;
  return { status: client ? "rejected" : "failed", message };
}
