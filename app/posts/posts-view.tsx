"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fetchPosts, type Post } from "@/lib/posts";
import { fetchUsers, type User } from "@/lib/users";
import { AuthorFilter, type Author } from "./author-filter";
import { Button } from "./button";
import { DeleteDialog } from "./delete-dialog";
import { PostCard, SkeletonCard } from "./post-card";
import { useOnline } from "./use-online";

type State =
  // slow is set once the first attempt fails and the request is retried.
  | { status: "loading"; slow: boolean }
  | { status: "error"; message: string }
  // authorIds comes from the posts as loaded, so an author stays in the filter after a
  // delete removes their last post, even when the users failed to load.
  | { status: "success"; posts: Post[]; authorIds: number[] };

const SKELETON_CARDS = 6;

const LIST = "grid items-start gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3";
const STATE_BOX =
  "flex flex-col items-center gap-3 rounded-2xl bg-surface px-8 py-[72px] text-center";

// A positive integer, or null for "All". Anything else in the URL is ignored.
function parseUserId(value: string | null) {
  return value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

// Every author with posts when the list loaded, or in the users list. Without the users,
// the name is "User N", so the filter works with the posts alone.
function listAuthors(authorIds: number[], users: User[]): Author[] {
  const names = new Map(users.map((user) => [user.id, user.name]));
  const ids = new Set([...names.keys(), ...authorIds]);
  return [...ids]
    .sort((a, b) => a - b)
    .map((id) => ({ id, name: names.get(id) ?? `User ${id}` }));
}

// pushState changes the URL without a request to the server, so filtering works offline.
// Next.js syncs it with useSearchParams, and back and forward restore the filter.
function showAuthor(userId: number | null) {
  const params = new URLSearchParams(window.location.search);
  if (userId === null) {
    params.delete("userId");
  } else {
    params.set("userId", String(userId));
  }
  const query = params.toString();
  window.history.pushState(null, "", query ? `?${query}` : window.location.pathname);
}

const LOADING: State = { status: "loading", slow: false };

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
  const [state, setState] = useState<State>(LOADING);
  // The users only add names. They never block the posts.
  const [users, setUsers] = useState<User[]>([]);
  // Bumped by Retry and Reload to run the effect again.
  const [attempt, setAttempt] = useState(0);
  // The post whose delete is being confirmed. The dialog is mounted only while it is set.
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const filterRef = useRef<HTMLSelectElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const requestedUserId = parseUserId(useSearchParams().get("userId"));

  useEffect(() => {
    // Aborted on unmount or when a newer request starts: the request and its retries stop,
    // and a late response is ignored.
    const controller = new AbortController();
    const { signal } = controller;
    // The status line says the connection is slow, so the user does not reload the page
    // and throw away the request that is still trying.
    function showSlow() {
      if (signal.aborted) return;
      setState((current) => (current.status === "loading" ? { ...current, slow: true } : current));
    }
    fetchPosts({ signal, onRetry: showSlow }).then((result) => {
      if (signal.aborted) return;
      setState(
        result.ok
          ? {
              status: "success",
              posts: result.data,
              authorIds: result.data.map((post) => post.userId),
            }
          : { status: "error", message: result.message },
      );
    });
    // A failure keeps the names already loaded, or the "User N" fallback.
    fetchUsers({ signal }).then((result) => {
      if (!signal.aborted && result.ok) setUsers(result.data);
    });
    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setState(LOADING);
    setAttempt((current) => current + 1);
  }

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
    setState((current) =>
      current.status === "success"
        ? { ...current, posts: current.posts.filter((post) => post.id !== deleted.id) }
        : current,
    );
    setDeleteTarget(null);
  }

  let status: string;
  if (state.status === "loading") {
    status = state.slow ? "Slow connection, still trying…" : "Loading posts…";
  } else if (state.status === "error") {
    status = "Posts unavailable";
  } else if (selected) {
    status = `${visiblePosts.length} of ${posts.length} ${posts.length === 1 ? "post" : "posts"}`;
  } else {
    status = posts.length === 1 ? "1 post" : `${posts.length} posts`;
  }

  return (
    <>
      <Header
        status={status}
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
        <div role="alert" className={`${STATE_BOX} border-2 border-accent-pink`}>
          <span className="rounded-full bg-accent-pink px-2.5 py-1 text-xs font-bold">Error</span>
          <h2 className="font-pixel text-[28px] font-bold">Couldn&apos;t load posts</h2>
          <p className="max-w-[440px] text-base leading-normal text-muted">{state.message}</p>
          <Button onClick={reload} className="mt-2">
            Retry
          </Button>
        </div>
      )}

      {state.status === "success" && visiblePosts.length === 0 && selected && (
        <div className={`${STATE_BOX} border-[1.5px] border-dashed border-border`}>
          <h2 className="font-pixel text-[28px] font-bold">No posts by {selected.name}</h2>
          <p className="max-w-[440px] text-base leading-normal text-muted">
            This author has no posts right now.
          </p>
          <Button variant="secondary" onClick={showAllPosts} className="mt-2">
            Show all posts
          </Button>
        </div>
      )}

      {state.status === "success" && visiblePosts.length === 0 && !selected && (
        <div className={`${STATE_BOX} border-[1.5px] border-dashed border-border`}>
          <h2 className="font-pixel text-[28px] font-bold">No posts yet</h2>
          <p className="max-w-[440px] text-base leading-normal text-muted">
            There are no posts to show right now. New posts will appear here.
          </p>
          <Button variant="secondary" onClick={reload} className="mt-2">
            Reload
          </Button>
        </div>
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
