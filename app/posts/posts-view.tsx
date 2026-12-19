"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import type { Post } from "@/lib/posts";
import { AuthorFilter } from "./author-filter";
import { listAuthors, parseUserId, showAuthor } from "./authors";
import { Button } from "./button";
import { DeleteDialog } from "./delete-dialog";
import { PostCard, SkeletonCard } from "./post-card";
import { StateBox } from "./state-box";
import { useOnline } from "./use-online";
import { usePosts, type PostsState } from "./use-posts";

const SKELETON_CARDS = 6;

const LIST = "grid items-start gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3";

// The status line under the title, announced to screen readers on every change.
// filtered means an author is selected, so the count reads "3 of 100 posts".
function statusText(state: PostsState, visibleCount: number, filtered: boolean) {
  if (state.status === "loading") {
    return state.slow ? "Slow connection, still trying…" : "Loading posts…";
  }
  if (state.status === "error") return "Posts unavailable";
  const total = state.posts.length;
  if (filtered) return `${visibleCount} of ${total} ${total === 1 ? "post" : "posts"}`;
  return total === 1 ? "1 post" : `${total} posts`;
}

function Header({ status, filter }: { status: string; filter: ReactNode }) {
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

function SkeletonList() {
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

export function PostsView() {
  const { state, users, reload, removePost } = usePosts();
  // The post whose delete is being confirmed. The dialog is mounted only while it is set.
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const filterRef = useRef<HTMLSelectElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const requestedUserId = parseUserId(useSearchParams().get("userId"));

  // The button disappears with the empty state, so the focus moves to the filter
  // instead of falling back to the top of the page.
  function showAllPosts() {
    showAuthor(null);
    filterRef.current?.focus();
  }

  const posts = state.status === "success" ? state.posts : [];
  const authors = listAuthors(state.status === "success" ? state.authorIds : [], users);
  // An id with no matching author is treated as "All".
  const selected = authors.find((author) => author.id === requestedUserId) ?? null;
  const visiblePosts = selected ? posts.filter((post) => post.userId === selected.id) : posts;
  const authorNames = new Map(authors.map((author) => [author.id, author.name]));

  function deleteButton(postId: number) {
    return listRef.current?.querySelector<HTMLButtonElement>(`[data-delete-id="${postId}"]`);
  }

  function cancelDelete() {
    if (deleteTarget) deleteButton(deleteTarget.id)?.focus();
    setDeleteTarget(null);
  }

  // The card and its button disappear, so the focus moves to the next card's Delete button
  // (the previous one for the last card, the filter when no card is left). A keyboard user
  // deleting several posts keeps their place in the list.
  function removeDeletedPost(deleted: Post) {
    const index = visiblePosts.findIndex((post) => post.id === deleted.id);
    // -1 if the filter changed while the dialog was open: the filter takes the focus.
    const neighbor = index === -1 ? undefined : (visiblePosts[index + 1] ?? visiblePosts[index - 1]);
    const nextFocus = neighbor ? deleteButton(neighbor.id) : filterRef.current;
    nextFocus?.focus();
    removePost(deleted.id);
    setDeleteTarget(null);
  }

  return (
    <>
      <Header
        status={statusText(state, visiblePosts.length, selected !== null)}
        filter={
          <AuthorFilter
            authors={authors}
            selectedId={selected?.id ?? null}
            disabled={state.status !== "success"}
            onChange={showAuthor}
            ref={filterRef}
          />
        }
      />

      {state.status === "loading" && <SkeletonList />}

      {state.status === "error" && (
        <StateBox tone="error" title="Couldn't load posts" action={<Button onClick={reload}>Retry</Button>}>
          {state.message}
        </StateBox>
      )}

      {state.status === "success" && visiblePosts.length === 0 && selected && (
        <StateBox
          tone="empty"
          title={`No posts by ${selected.name}`}
          action={
            <Button variant="secondary" onClick={showAllPosts}>
              Show all posts
            </Button>
          }
        >
          This author has no posts right now.
        </StateBox>
      )}

      {state.status === "success" && visiblePosts.length === 0 && !selected && (
        <StateBox
          tone="empty"
          title="No posts yet"
          action={
            <Button variant="secondary" onClick={reload}>
              Reload
            </Button>
          }
        >
          There are no posts to show right now. New posts will appear here.
        </StateBox>
      )}

      {state.status === "success" && visiblePosts.length > 0 && (
        <ul ref={listRef} className={LIST}>
          {visiblePosts.map((post) => (
            <li key={post.id}>
              <PostCard
                post={post}
                authorName={authorNames.get(post.userId) ?? `User ${post.userId}`}
                onDelete={setDeleteTarget}
              />
            </li>
          ))}
        </ul>
      )}

      {deleteTarget && (
        <DeleteDialog post={deleteTarget} onCancel={cancelDelete} onDeleted={removeDeletedPost} />
      )}
    </>
  );
}
