import type { Post } from "@/lib/posts";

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

type PostCardProps = { post: Post; authorName: string; onDelete: (post: Post) => void };

export function PostCard({ post, authorName, onDelete }: PostCardProps) {
  return (
    <article className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate rounded-full bg-accent-green px-2.5 py-1 text-xs font-bold">
          {authorName}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <p className="text-xs text-muted">#{post.id}</p>
          {/* The label names the post, so a screen reader does not hear 100 identical buttons.
              data-delete-id lets the page move the focus here after a nearby card is deleted.
              The negative margin keeps the 32 px target from making the row taller. */}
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
        </div>
      </div>
      <h2 className="text-lg leading-[1.3] font-bold break-words">{post.title}</h2>
      <p className="line-clamp-3 text-sm leading-normal break-words text-muted">{post.body}</p>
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
