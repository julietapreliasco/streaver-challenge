import { z } from "zod";

export const PostSchema = z.object({
  id: z.int().positive(),
  userId: z.int().positive(),
  title: z.string(),
  body: z.string(),
});

export type Post = z.infer<typeof PostSchema>;

const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type FetchPostsResult = { ok: true; posts: Post[] } | { ok: false; message: string };

// Returns a result instead of throwing, so the view handles every failure the same way.
// The response is validated: a 200 with the wrong shape is an error, not a crash in a card.
export async function fetchPosts(): Promise<FetchPostsResult> {
  let response: Response;
  try {
    response = await fetch("/api/posts");
  } catch {
    return { ok: false, message: "Can't reach the server. Check your connection and try again." };
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const apiError = ApiErrorSchema.safeParse(body);
    return {
      ok: false,
      message: apiError.success
        ? apiError.data.error.message
        : `Couldn't load the posts (HTTP ${response.status}).`,
    };
  }

  const posts = z.array(PostSchema).safeParse(body);
  if (!posts.success) {
    return { ok: false, message: "The server sent an unexpected response. Please try again." };
  }
  return { ok: true, posts: posts.data };
}
