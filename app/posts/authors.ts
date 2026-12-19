import type { User } from "@/lib/users";

export type Author = { id: number; name: string };

// A positive integer, or null for "All". Anything else in the URL is ignored.
export function parseUserId(value: string | null) {
  return value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

// Every author with posts when the list loaded, or in the users list. Without the users,
// the name is "User N", so the filter works with the posts alone.
export function listAuthors(authorIds: number[], users: User[]): Author[] {
  const names = new Map(users.map((user) => [user.id, user.name]));
  const ids = new Set([...names.keys(), ...authorIds]);
  return [...ids]
    .sort((a, b) => a - b)
    .map((id) => ({ id, name: names.get(id) ?? `User ${id}` }));
}

// The one helper here with a side effect: it writes to window.history, so it runs only in the
// browser. pushState changes the URL without a request to the server, so filtering works
// offline. Next.js syncs it with useSearchParams, and back and forward restore the filter.
export function showAuthor(userId: number | null) {
  const params = new URLSearchParams(window.location.search);
  if (userId === null) {
    params.delete("userId");
  } else {
    params.set("userId", String(userId));
  }
  const query = params.toString();
  window.history.pushState(null, "", query ? `?${query}` : window.location.pathname);
}
