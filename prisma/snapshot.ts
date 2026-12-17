import { z } from "zod";

// Only the fields the app stores. Zod drops the rest of the JSONPlaceholder user (address, phone…).
const userSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  username: z.string().min(1),
  email: z.email(),
});

const postSchema = z.object({
  id: z.number().int().positive(),
  userId: z.number().int().positive(),
  title: z.string().min(1),
  body: z.string().min(1),
});

export const snapshotSchema = z
  .object({
    users: z.array(userSchema),
    posts: z.array(postSchema),
  })
  .superRefine(({ users, posts }, ctx) => {
    const userIds = new Set(users.map((user) => user.id));
    posts.forEach((post, index) => {
      if (!userIds.has(post.userId)) {
        ctx.addIssue({
          code: "custom",
          path: ["posts", index, "userId"],
          message: `Post ${post.id} references missing user ${post.userId}`,
        });
      }
    });
  });

export type Snapshot = z.infer<typeof snapshotSchema>;

export function parseSnapshot(input: unknown): Snapshot {
  return snapshotSchema.parse(input);
}
