"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { Post } from "@/lib/posts";
import { AuthorFilter } from "./author-filter";
import { listAuthors, parseUserId, showAuthor } from "./authors";
import { Button } from "./button";
import { DeleteDialog } from "./delete-dialog";
import { PostCard } from "./post-card";
import { Header, LIST, RefreshError, SkeletonList, statusText } from "./posts-shell";
import { Snackbar, useSnackbar } from "./snackbar";
import { StateBox } from "./state-box";
import { useListFocus } from "./use-list-focus";
import { useOutbox } from "./use-outbox";
import { usePosts } from "./use-posts";

const DELETED = "Post deleted.";
const QUEUED = "Couldn't reach the server. The post will be deleted when the connection is back.";

export function PostsView() {
  const { loaded, request, users, reload, removePost } = usePosts();
  const snackbar = useSnackbar();
  // The post whose delete is being confirmed. The dialog is mounted only while it is set.
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const requestedUserId = parseUserId(useSearchParams().get("userId"));

  const posts = loaded?.posts ?? [];
  const authors = listAuthors(loaded?.authorIds ?? [], users);
  // An id with no matching author is treated as "All".
  const selected = authors.find((author) => author.id === requestedUserId) ?? null;
  const visiblePosts = selected ? posts.filter((post) => post.userId === selected.id) : posts;
  const authorNames = new Map(authors.map((author) => [author.id, author.name]));

  const { listRef, filterRef, ...focus } = useListFocus(visiblePosts);

  // A queued delete confirmed by a sync. The focus moves only if it was on that card, such as
  // on its Undo button: the user may be anywhere else on the page.
  function removeSyncedPost(postId: number) {
    if (focus.hasFocus(postId)) focus.focusNeighborOf(postId);
    removePost(postId);
  }

  // A queued delete refused by the server: the card swaps Undo for its Delete button again.
  function restoreSyncedPost(postId: number, restore: () => void) {
    const hadFocus = focus.hasFocus(postId);
    flushSync(restore);
    if (hadFocus) focus.focusCard(postId);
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

  // The button disappears with the empty state, so the focus moves to the filter.
  function showAllPosts() {
    showAuthor(null);
    focus.focusFilter();
  }

  function cancelDelete() {
    if (deleteTarget) focus.focusCard(deleteTarget.id);
    setDeleteTarget(null);
  }

  // Retry hides the banner and its button, while the posts stay on screen.
  function retryRefresh() {
    focus.focusFilter();
    reload();
  }

  // The server confirmed the delete: the card and its button disappear.
  function removeDeletedPost(deleted: Post) {
    focus.focusNeighborOf(deleted.id);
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
    focus.focusCard(post.id);
    snackbar.announce(QUEUED);
  }

  function undoDelete(post: Post) {
    flushSync(() => outbox.undo(post.id));
    focus.focusCard(post.id);
  }

  function retryDelete(post: Post) {
    flushSync(() => outbox.retry(post.id));
    focus.focusCard(post.id);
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
