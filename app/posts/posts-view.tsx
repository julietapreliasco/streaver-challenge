"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { Post } from "@/lib/posts";
import { AuthorFilter } from "./author-filter";
import { listAuthors, parseUserId, showAuthor } from "./authors";
import { Button } from "./button";
import { DeleteDialog } from "./delete-dialog";
import { PostCard, SkeletonCard } from "./post-card";
import { Snackbar, useSnackbar } from "./snackbar";
import { StateBox } from "./state-box";
import { useOnline } from "./use-online";
import { useOutbox } from "./use-outbox";
import { usePosts, type LoadedPosts, type PostsRequest } from "./use-posts";

const SKELETON_CARDS = 6;

const LIST = "grid items-start gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3";

const SLOW = "Slow connection, still trying…";

const DELETED = "Post deleted.";
const QUEUED = "Couldn't reach the server. The post will be deleted when the connection is back.";

function countPosts(count: number) {
  return count === 1 ? "1 post" : `${count} posts`;
}

// The status line under the title, announced to screen readers on every change.
// filtered means an author is selected, so the count reads "3 of 100 posts".
function statusText(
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
function RefreshError({ message, savedAt, onRetry }: RefreshErrorProps) {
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
  const { loaded, request, users, reload, removePost } = usePosts();
  const snackbar = useSnackbar();
  // The post whose delete is being confirmed. The dialog is mounted only while it is set.
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const filterRef = useRef<HTMLSelectElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const requestedUserId = parseUserId(useSearchParams().get("userId"));

  const posts = loaded?.posts ?? [];
  const authors = listAuthors(loaded?.authorIds ?? [], users);
  // An id with no matching author is treated as "All".
  const selected = authors.find((author) => author.id === requestedUserId) ?? null;
  const visiblePosts = selected ? posts.filter((post) => post.userId === selected.id) : posts;
  const authorNames = new Map(authors.map((author) => [author.id, author.name]));

  // The button that takes the focus on a card: Delete, or Undo while a delete waits.
  function cardButton(postId: number) {
    return listRef.current?.querySelector<HTMLButtonElement>(
      `[data-delete-id="${postId}"], [data-undo-id="${postId}"]`,
    );
  }

  function cardOf(postId: number) {
    return listRef.current?.querySelector(`[data-post-id="${postId}"]`);
  }

  // A card about to disappear passes the focus to the next card (the previous one for the
  // last card, the filter when no card is left). A keyboard user deleting several posts keeps
  // their place in the list.
  function focusNeighborOf(postId: number) {
    const index = visiblePosts.findIndex((post) => post.id === postId);
    // -1 if the filter changed while the dialog was open: the filter takes the focus.
    const neighbor = index === -1 ? undefined : (visiblePosts[index + 1] ?? visiblePosts[index - 1]);
    const nextFocus = neighbor ? cardButton(neighbor.id) : filterRef.current;
    nextFocus?.focus();
  }

  // A queued delete confirmed by a sync. The focus moves only if it was on that card, such as
  // on its Undo button: the user may be anywhere else on the page.
  function removeSyncedPost(postId: number) {
    if (cardOf(postId)?.contains(document.activeElement)) focusNeighborOf(postId);
    removePost(postId);
  }

  // A queued delete refused by the server: the card swaps Undo for its Delete button again.
  // If the focus was on Undo, it moves to that Delete button instead of the top of the page.
  function restoreSyncedPost(postId: number, restore: () => void) {
    const hadFocus = cardOf(postId)?.contains(document.activeElement);
    flushSync(restore);
    if (hadFocus) cardButton(postId)?.focus();
  }

  const outbox = useOutbox({
    onDeleted: removeSyncedPost,
    onRestored: restoreSyncedPost,
    announce: snackbar.announce,
  });

  // A successful load means the connection works, so the queued deletes are sent.
  const { sync } = outbox;
  useEffect(() => {
    if (request.status === "done") void sync();
  }, [request, sync]);

  // The button disappears with the empty state, so the focus moves to the filter
  // instead of falling back to the top of the page.
  function showAllPosts() {
    showAuthor(null);
    filterRef.current?.focus();
  }

  function cancelDelete() {
    if (deleteTarget) cardButton(deleteTarget.id)?.focus();
    setDeleteTarget(null);
  }

  // Retry hides the banner and its button, so the focus moves to the filter instead of
  // falling back to the top of the page, while the posts stay on screen.
  function retryRefresh() {
    filterRef.current?.focus();
    reload();
  }

  // The server confirmed the delete: the card and its button disappear.
  function removeDeletedPost(deleted: Post) {
    focusNeighborOf(deleted.id);
    removePost(deleted.id);
    setDeleteTarget(null);
    snackbar.announce(DELETED);
  }

  // The card swaps its Delete and Undo buttons in each of these, so the change is rendered
  // at once (flushSync) and the focus moves to the button that took the place of the old one.
  function queueDelete(post: Post) {
    flushSync(() => {
      outbox.enqueue(post.id);
      setDeleteTarget(null);
    });
    // The card is hidden if the filter changed while the dialog was open: the filter takes
    // the focus, as after a confirmed delete.
    (cardButton(post.id) ?? filterRef.current)?.focus();
    snackbar.announce(QUEUED);
  }

  function undoDelete(post: Post) {
    flushSync(() => outbox.undo(post.id));
    cardButton(post.id)?.focus();
  }

  function retryDelete(post: Post) {
    flushSync(() => outbox.retry(post.id));
    cardButton(post.id)?.focus();
  }

  return (
    <>
      <Header
        status={statusText(loaded, request, visiblePosts.length, selected !== null)}
        filter={
          <AuthorFilter
            authors={authors}
            selectedId={selected?.id ?? null}
            disabled={!loaded}
            onChange={showAuthor}
            ref={filterRef}
          />
        }
      />

      {!loaded && request.status === "loading" && <SkeletonList />}

      {!loaded && request.status === "error" && (
        <StateBox tone="error" title="Couldn't load posts" action={<Button onClick={reload}>Retry</Button>}>
          {request.message}
        </StateBox>
      )}

      {loaded && request.status === "error" && (
        <RefreshError message={request.message} savedAt={loaded.savedAt} onRetry={retryRefresh} />
      )}

      {loaded && visiblePosts.length === 0 && selected && (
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

      {loaded && visiblePosts.length === 0 && !selected && (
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

      {loaded && visiblePosts.length > 0 && (
        <ul ref={listRef} className={LIST}>
          {visiblePosts.map((post) => (
            <li key={post.id} data-post-id={post.id}>
              <PostCard
                post={post}
                authorName={authorNames.get(post.userId) ?? `User ${post.userId}`}
                deleteState={outbox.deleteState(post.id)}
                onDelete={setDeleteTarget}
                onUndo={undoDelete}
                onRetry={retryDelete}
              />
            </li>
          ))}
        </ul>
      )}

      {deleteTarget && (
        <DeleteDialog
          post={deleteTarget}
          onCancel={cancelDelete}
          onDeleted={removeDeletedPost}
          onQueued={queueDelete}
        />
      )}

      <Snackbar message={snackbar.message} onDismiss={snackbar.dismiss} />
    </>
  );
}
