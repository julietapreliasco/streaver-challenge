import { z } from "zod";
import { fetchJson } from "./fetch-json";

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
