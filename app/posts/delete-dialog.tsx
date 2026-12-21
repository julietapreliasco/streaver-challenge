import { useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { deletePost, type Post } from "@/lib/posts";
import { Button } from "./button";

type Status = { name: "confirm" } | { name: "deleting" } | { name: "error"; message: string };

type DeleteDialogProps = {
  post: Post;
  // The user closed the dialog without deleting.
  onCancel: () => void;
  // The server confirmed the delete. The dialog is already closed.
  onDeleted: (post: Post) => void;
  // The server could not be reached, so the delete waits in the outbox. The dialog is
  // already closed.
  onQueued: (post: Post) => void;
};

// A native <dialog> opened with showModal(): the browser traps the focus, makes the page
// inert and closes it on Escape. The parent mounts it only while a delete is being confirmed.
export function DeleteDialog({ post, onCancel, onDeleted, onQueued }: DeleteDialogProps) {
  const [status, setStatus] = useState<Status>({ name: "confirm" });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Set before a close that ends the delete, so the close event is not reported as a cancel.
  const doneRef = useRef(false);
  const deleting = status.name === "deleting";
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    // No cleanup: closing would fire a close event, which reads as a cancel when Strict Mode
    // runs the effect twice. Removing the element from the page already closes it.
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Cancel is the safe default for a destructive action.
    cancelRef.current?.focus();
  }, []);

  async function confirm() {
    if (deleting) return;
    setStatus({ name: "deleting" });
    const result = await deletePost(post.id);
    // A server error stays in the dialog, where the user is waiting and can try again.
    if (result.status === "rejected" || result.status === "failed") {
      setStatus({ name: "error", message: result.message });
      return;
    }
    doneRef.current = true;
    // Closing first removes the inert page, so the parent can move the focus.
    dialogRef.current?.close();
    if (result.status === "deleted") onDeleted(post);
    else onQueued(post);
  }

  // Escape must not close the dialog while the request is in flight: the user would lose
  // the result. Blocking keydown stops the close request, and blocking cancel covers
  // browsers that skip the keydown check.
  function blockEscape(event: KeyboardEvent) {
    if (deleting && event.key === "Escape") event.preventDefault();
  }

  function blockCancel(event: SyntheticEvent) {
    if (deleting) event.preventDefault();
  }

  // Escape and the Cancel button both end here, through the native close event.
  function handleClose() {
    if (!doneRef.current) onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={blockEscape}
      onCancel={blockCancel}
      onClose={handleClose}
      className="m-auto w-[calc(100%-40px)] max-w-[480px] rounded-2xl border-[1.5px] border-ink bg-surface p-8 text-ink backdrop:bg-ink/40"
    >
      <div className="flex flex-col gap-3">
        <h2 id={titleId} className="font-pixel text-[28px] leading-[1.1] font-bold">
          Delete this post?
        </h2>
        <p id={descriptionId} className="text-base leading-normal break-words text-muted">
          &ldquo;{post.title}&rdquo; will be deleted for everyone. This can&apos;t be undone.
        </p>

        {status.name === "error" && (
          <p
            role="alert"
            className="rounded-lg border-2 border-accent-pink px-4 py-3 text-sm leading-normal"
          >
            <span className="font-bold">Couldn&apos;t delete the post.</span> {status.message}
          </p>
        )}

        <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            ref={cancelRef}
            variant="secondary"
            disabled={deleting}
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </Button>
          {/* aria-disabled instead of disabled: a disabled button drops the focus to the body. */}
          <Button variant="danger" aria-disabled={deleting} onClick={confirm}>
            {deleting ? "Deleting…" : status.name === "error" ? "Try again" : "Delete"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
