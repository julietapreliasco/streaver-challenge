"use client";

import type { ReactNode } from "react";
import { AuthorFilter } from "./author-filter";
import { Button } from "./button";
import { SkeletonCard } from "./post-card";
import { useOnline } from "./use-online";
import type { LoadedPosts, PostsRequest } from "./use-posts";

// The parts of the posts page that only show state: the header with its status line, the
// refresh error banner and the loading skeleton.

const SKELETON_CARDS = 6;

export const LIST = "grid items-start gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3";

const SLOW = "Slow connection, still trying…";

function countPosts(count: number) {
  return count === 1 ? "1 post" : `${count} posts`;
}

// The status line under the title, announced to screen readers on every change.
// filtered means an author is selected, so the count reads "3 of 100 posts".
export function statusText(
  loaded: LoadedPosts | null,
  request: PostsRequest,
  visibleCount: number,
  filtered: boolean,
) {
  if (!loaded) {
    if (request.status === "error") return "Posts unavailable";
    return request.status === "loading" && request.slow ? SLOW : "Loading posts…";
  }
  const total = loaded.posts.length;
  const count = filtered ? `${visibleCount} of ${countPosts(total)}` : countPosts(total);
  // The posts on screen come from the cache or an earlier load until the request ends.
  if (request.status === "loading") return `${count} · ${request.slow ? SLOW : "Updating…"}`;
  return count;
}

function formatSavedAt(savedAt: number) {
  return new Date(savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

type RefreshErrorProps = { message: string; savedAt: number; onRetry: () => void };

// Shown above the posts when a refresh fails: they stay on screen, so the user can keep
// reading offline and knows how old they are.
export function RefreshError({ message, savedAt, onRetry }: RefreshErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border-2 border-accent-pink bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm leading-normal">
        <span className="font-bold">Couldn&apos;t refresh the posts.</span> {message}{" "}
        <span className="text-muted">Last updated {formatSavedAt(savedAt)}.</span>
      </p>
      <Button onClick={onRetry} className="shrink-0">
        Retry
      </Button>
    </div>
  );
}

export function Header({ status, filter }: { status: string; filter: ReactNode }) {
  const online = useOnline();
  return (
    <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <p className="text-xs font-bold tracking-[0.06em] text-muted">STREAVER CHALLENGE</p>
          {/* Always in the page, so screen readers announce the badge when it appears. */}
          <span aria-live="polite">
            {!online && (
              <span className="rounded-full bg-accent-pink px-2.5 py-1 text-xs font-bold">
                You&apos;re offline
              </span>
            )}
          </span>
        </div>
        <h1 className="font-pixel text-4xl leading-[1.1] font-bold md:text-[44px]">Posts</h1>
        {/* Announces each change of state to screen readers. */}
        <p role="status" className="text-base text-muted">
          {status}
        </p>
      </div>
      {filter}
    </header>
  );
}

export function SkeletonList() {
  return (
    <ul aria-hidden="true" className={LIST}>
      {Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <li key={index}>
          <SkeletonCard />
        </li>
      ))}
    </ul>
  );
}

// The Suspense fallback while the URL is read: the same shell as the loading state.
export function PostsViewFallback() {
  return (
    <>
      <Header status="Loading posts…" filter={<AuthorFilter authors={[]} selectedId={null} disabled />} />
      <SkeletonList />
    </>
  );
}
