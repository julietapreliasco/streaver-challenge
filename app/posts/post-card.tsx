import type { Post } from "@/lib/posts";

const CARD = "flex flex-col gap-3 rounded-xl border border-border bg-surface p-6";

export function PostCard({ post, authorName }: { post: Post; authorName: string }) {
  return (
    <article className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate rounded-full bg-accent-green px-2.5 py-1 text-xs font-bold">
          {authorName}
        </span>
        <p className="text-xs text-muted">#{post.id}</p>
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
