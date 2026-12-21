import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Post } from "@/lib/posts";
import type { DeleteState } from "./use-outbox";

const CARD = "flex flex-col gap-3 rounded-xl border border-border bg-surface p-6";

// Drawn inline: one icon does not justify an icon library.
function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

const CARD_ACTION =
  "rounded-lg border-[1.5px] border-ink bg-surface px-3 py-1 text-sm font-bold hover:bg-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-disabled:opacity-50";

type DeleteStatusProps = {
  post: Post;
  state: DeleteState;
  onUndo: (post: Post) => void;
  onRetry: (post: Post) => void;
};

// Shown instead of the Delete button while a delete waits in the outbox or after it failed:
// the card stays until the server confirms. The labels name the post, like the Delete button.
// data-undo-id lets the page move the focus here.
function DeleteStatus({ post, state, onUndo, onRetry }: DeleteStatusProps) {
  const sending = state === "sending";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-accent-pink px-3 py-2">
      <p className="text-sm leading-normal">
        {state === "failed" ? (
          <>
            <span className="font-bold">Couldn&apos;t delete</span> · server error
          </>
        ) : (
          <>
            <span className="font-bold">Pending deletion</span> ·{" "}
            {sending ? "syncing…" : "will sync when online"}
          </>
        )}
      </p>
      <div className="flex gap-2">
        {state === "failed" && (
          <button
            type="button"
            aria-label={`Retry delete: ${post.title}`}
            onClick={() => onRetry(post)}
            className={CARD_ACTION}
          >
            Retry
          </button>
        )}
        {/* aria-disabled instead of disabled: a disabled button drops the focus to the body. */}
        <button
          type="button"
          aria-label={`Undo delete: ${post.title}`}
          aria-disabled={sending}
          data-undo-id={post.id}
          onClick={() => {
            if (!sending) onUndo(post);
          }}
          className={CARD_ACTION}
        >
          Undo
        </button>
      </div>
    </div>
  );
}

type PostCardProps = {
  post: Post;
  authorName: string;
  // null when no delete is waiting or failed.
  deleteState: DeleteState | null;
  onDelete: (post: Post) => void;
  onUndo: (post: Post) => void;
  onRetry: (post: Post) => void;
};

export function PostCard({
  post,
  authorName,
  deleteState,
  onDelete,
  onUndo,
  onRetry,
}: PostCardProps) {
  const [expanded, setExpanded] = useState(false);
  // Whether the collapsed body is cut by the 3-line clamp. A body that fits gets no button.
  const [clamped, setClamped] = useState(false);
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const bodyId = useId();

  // Measured while collapsed, again whenever the card changes size (a rotated phone, a
  // different number of columns). Not while expanded, so "Show less" stays. A layout effect
  // measures before the first paint, so a clamped card never grows a frame later.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body || expanded) return;
    const measure = () => setClamped(body.scrollHeight > body.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <article className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate rounded-full bg-accent-green px-2.5 py-1 text-xs font-bold">
          {authorName}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <p className="text-xs text-muted">#{post.id}</p>
          {deleteState === null && (
            // The label names the post, so a screen reader does not hear 100 identical buttons.
            // data-delete-id lets the page move the focus here after a nearby card is deleted.
            // The negative margin keeps the 32 px target from making the row taller.
            <button
              type="button"
              aria-label={`Delete post: ${post.title}`}
              title="Delete post"
              data-delete-id={post.id}
              onClick={() => onDelete(post)}
              className="-my-[5px] -mr-2 rounded-lg p-[7px] text-muted hover:bg-accent-pink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <TrashIcon />
            </button>
          )}
        </div>
      </div>
      <h2 className="text-lg leading-[1.3] font-bold break-words">{post.title}</h2>
      {/* The clamp is CSS only, so a screen reader reads the whole body either way. */}
      <p
        ref={bodyRef}
        id={bodyId}
        className={`text-sm leading-normal break-words text-muted ${expanded ? "" : "line-clamp-3"}`}
      >
        {post.body}
      </p>
      {clamped && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((current) => !current)}
          className="self-start rounded text-sm font-bold underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {expanded ? "Show less" : "Show more"}
          {/* Names the post, like the Delete button, so a screen reader does not hear 100
              identical buttons. */}
          <span className="sr-only">: {post.title}</span>
        </button>
      )}
      {deleteState && (
        <DeleteStatus post={post} state={deleteState} onUndo={onUndo} onRetry={onRetry} />
      )}
    </article>
  );
}

// Same size as a card, so the layout does not jump when the posts arrive.
export function SkeletonCard() {
  return (
    <div className={CARD}>
      <div className="h-[22px] w-[110px] rounded-full bg-skeleton" />
      <div className="h-[18px] w-full rounded bg-skeleton" />
      <div className="h-[18px] w-[200px] max-w-full rounded bg-skeleton" />
      <div className="h-3 w-full rounded bg-skeleton" />
      <div className="h-3 w-full rounded bg-skeleton" />
      <div className="h-3 w-[240px] max-w-full rounded bg-skeleton" />
    </div>
  );
}
