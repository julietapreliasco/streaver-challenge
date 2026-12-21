import { z } from "zod";

// Bump it when the shape of a cached value changes: entries saved by an older version fail
// validation and are discarded. The outbox uses it too, so a bump also drops the deletes that
// wait for a connection: those are user actions, not data the server can send again.
const CACHE_VERSION = 1;

export type Cached<T> = { data: T; savedAt: number };

function entrySchema<T>(data: z.ZodType<T>) {
  return z.object({ version: z.literal(CACHE_VERSION), savedAt: z.number(), data });
}

// localStorage can throw, such as when the browser blocks storage for the site.
function removeEntry(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to clean up if storage is blocked.
  }
}

// The saved value, or null when there is none. An entry that fails validation (corrupt,
// edited by hand or saved by an older version) is removed, so it never reaches the UI.
export function readCache<T>(key: string, schema: z.ZodType<T>): Cached<T> | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    // Invalid JSON fails the validation below.
  }
  const entry = entrySchema(schema).safeParse(json);
  if (!entry.success) {
    removeEntry(key);
    return null;
  }
  return { data: entry.data.data, savedAt: entry.data.savedAt };
}

// Returns false when the browser refuses the write (storage full or blocked), so a caller
// that must not lose data can keep it in memory.
export function writeCache<T>(key: string, data: T, savedAt = Date.now()): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ version: CACHE_VERSION, savedAt, data }));
    return true;
  } catch {
    return false;
  }
}
