import { z } from "zod";
import { readCache, writeCache } from "./cache";
import type { DeleteResult } from "./posts";

// The localStorage key of the deletes that wait for a connection.
export const OUTBOX_KEY = "streaver:outbox";

// The ids of the posts to delete, oldest first.
const OutboxSchema = z.array(z.int().positive());

export function readOutbox(): number[] {
  return readCache(OUTBOX_KEY, OutboxSchema)?.data ?? [];
}

// Returns false when the browser refuses the write: the caller keeps the queue in memory, so
// the deletes still sync while the page stays open.
export function writeOutbox(ids: readonly number[]): boolean {
  return writeCache(OUTBOX_KEY, ids);
}

// Sends the queued deletes one at a time, oldest first, and reports each result as it ends.
// It stops at the first one with no answer: with no connection, the rest would fail the
// same way. queued() is read before each send, so a delete undone meanwhile is skipped and
// one queued meanwhile is sent too. Each id is sent at most once per sync.
export async function syncOutbox(
  queued: () => readonly number[],
  send: (id: number) => Promise<DeleteResult>,
  onResult: (id: number, result: DeleteResult) => void,
): Promise<void> {
  const sent = new Set<number>();
  for (;;) {
    const id = queued().find((queuedId) => !sent.has(queuedId));
    if (id === undefined) return;
    sent.add(id);
    const result = await send(id);
    onResult(id, result);
    if (result.status === "unreachable") return;
  }
}

function plural(count: number, word: string) {
  return count === 1 ? `1 ${word}` : `${count} ${word}s`;
}

// One message for the whole sync, so several results do not replace each other in the
// snackbar. null when nothing changed: every delete is still waiting.
export function summarizeSync(results: readonly DeleteResult[]): string | null {
  const count = (status: DeleteResult["status"]) =>
    results.filter((result) => result.status === status).length;
  const deleted = count("deleted");
  const rejected = count("rejected");
  const failed = count("failed");

  const parts: string[] = [];
  if (deleted > 0) parts.push(`Deleted ${plural(deleted, "pending post")}.`);
  if (rejected > 0) {
    parts.push(
      `The server refused to delete ${plural(rejected, "post")}, so ${rejected === 1 ? "it is" : "they are"} back in the list.`,
    );
  }
  if (failed > 0) {
    parts.push(`Couldn't delete ${plural(failed, "post")} because of a server error. Use Retry on the card.`);
  }
  return parts.length > 0 ? parts.join(" ") : null;
}
