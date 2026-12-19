import { z } from "zod";
import { fetchJson, type FetchOptions } from "./fetch-json";

// Only the fields the page shows. Zod drops the rest of the API response.
export const UserSchema = z.object({
  id: z.int().positive(),
  name: z.string(),
});

export type User = z.infer<typeof UserSchema>;

export function fetchUsers(options?: FetchOptions) {
  return fetchJson("/api/users", z.array(UserSchema), "users", options);
}
