import { useCallback, useEffect, useRef, useState } from "react";
import { readOutbox, summarizeSync, syncOutbox, writeOutbox } from "@/lib/outbox";
import { deletePost, type DeleteResult } from "@/lib/posts";

// Where a post's delete stands when it ended outside the dialog:
// - pending: waits in the outbox for a connection.
// - sending: its request is in flight, so it can no longer be undone.
// - failed: the server answered with an error during a sync. It left the outbox, so the
//   user decides whether to retry.
export type DeleteState = "pending" | "sending" | "failed";

type OutboxOptions = {
  // The server confirmed a queued delete.
  onDeleted: (id: number) => void;
  // The server refused a queued delete, so the card goes back to normal. restore() makes the
  // change: the page calls it, then moves the focus if it was on the card's Undo button.
  onRestored: (id: number, restore: () => void) => void;
  // One summary message per sync, for the snackbar.
  announce: (message: string) => void;
};

function without(ids: ReadonlySet<number>, id: number) {
  const next = new Set(ids);
  next.delete(id);
  return next;
}

// The deletes that could not reach the server. They are saved in localStorage and sent again
// on page load, when the browser comes back online, when the tab becomes visible and after
// each successful load of the posts. A flag keeps two syncs from running at once.
export function useOutbox({ onDeleted, onRestored, announce }: OutboxOptions) {
  const [queue, setQueue] = useState<readonly number[]>(readOutbox);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [failed, setFailed] = useState<ReadonlySet<number>>(() => new Set());
  // The queue as a sync reads it between two sends: state would be one render behind.
  const queueRef = useRef(queue);
  const syncing = useRef(false);
  // Set when a sync is asked for while one runs, such as a Retry or a successful load: the
  // running sync already sent those ids, so it goes over the queue once more at the end.
  const rerun = useRef(false);
  // The latest callbacks, for a sync that started on an earlier render.
  const callbacks = useRef({ onDeleted, onRestored, announce });
  useEffect(() => {
    callbacks.current = { onDeleted, onRestored, announce };
  });

  // A failed write keeps the queue in memory: the deletes still sync while the page is open.
  const updateQueue = useCallback((next: readonly number[]) => {
    queueRef.current = next;
    setQueue(next);
    writeOutbox(next);
  }, []);

  const sync = useCallback(async () => {
    if (syncing.current) {
      rerun.current = true;
      return;
    }
    syncing.current = true;
    const results: DeleteResult[] = [];
    try {
      do {
        rerun.current = false;
        if (queueRef.current.length === 0) break;
        await syncOutbox(
          () => queueRef.current,
          async (id) => {
            setSendingId(id);
            try {
              return await deletePost(id);
            } finally {
              setSendingId(null);
            }
          },
          (id, result) => {
            results.push(result);
            // Still no connection: the delete stays queued for the next sync.
            if (result.status === "unreachable") return;
            const dequeue = () =>
              updateQueue(queueRef.current.filter((queuedId) => queuedId !== id));
            // A rejected delete would fail the same way again, so the card goes back to normal.
            if (result.status === "rejected") {
              callbacks.current.onRestored(id, dequeue);
              return;
            }
            dequeue();
            if (result.status === "failed") setFailed((current) => new Set(current).add(id));
            if (result.status === "deleted") callbacks.current.onDeleted(id);
          },
        );
      } while (rerun.current);
    } finally {
      syncing.current = false;
    }
    // One message for the whole sync, reruns included.
    const summary = summarizeSync(results);
    if (summary) callbacks.current.announce(summary);
  }, [updateQueue]);

  useEffect(() => {
    void sync();
    function syncWhenOnline() {
      void sync();
    }
    function syncWhenVisible() {
      if (document.visibilityState === "visible") void sync();
    }
    window.addEventListener("online", syncWhenOnline);
    document.addEventListener("visibilitychange", syncWhenVisible);
    return () => {
      window.removeEventListener("online", syncWhenOnline);
      document.removeEventListener("visibilitychange", syncWhenVisible);
    };
  }, [sync]);

  function deleteState(id: number): DeleteState | null {
    if (id === sendingId) return "sending";
    if (queue.includes(id)) return "pending";
    if (failed.has(id)) return "failed";
    return null;
  }

  // Queued when the delete got no answer, never based on navigator.onLine.
  function enqueue(id: number) {
    setFailed((current) => without(current, id));
    updateQueue([...queueRef.current.filter((queuedId) => queuedId !== id), id]);
  }

  // A delete in flight can no longer be undone: the server may already have it.
  function undo(id: number) {
    if (id === sendingId) return;
    setFailed((current) => without(current, id));
    updateQueue(queueRef.current.filter((queuedId) => queuedId !== id));
  }

  function retry(id: number) {
    enqueue(id);
    void sync();
  }

  return { deleteState, enqueue, undo, retry, sync };
}
