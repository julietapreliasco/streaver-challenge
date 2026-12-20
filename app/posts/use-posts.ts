import { use, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import { readCache, writeCache } from "@/lib/cache";
import { POSTS_CACHE_KEY, PostListSchema, fetchPosts, type Post } from "@/lib/posts";
import { USERS_CACHE_KEY, UserListSchema, fetchUsers, type User } from "@/lib/users";

// The last list of posts the page has: from the cache until the server answers, then from
// the server. savedAt is when the server sent it. authorIds comes from the posts as loaded,
// so an author stays in the filter after a delete removes their last post, even when the
// users failed to load.
export type LoadedPosts = { posts: Post[]; authorIds: number[]; savedAt: number };

// The request for the posts. A failure keeps the loaded posts visible.
export type PostsRequest =
  // slow is set once the first attempt fails and the request is retried.
  | { status: "loading"; slow: boolean }
  | { status: "error"; message: string }
  | { status: "done" };

const LOADING: PostsRequest = { status: "loading", slow: false };

function toLoaded(posts: Post[], savedAt: number): LoadedPosts {
  return { posts, authorIds: posts.map((post) => post.userId), savedAt };
}

function readCachedPosts() {
  const cached = readCache(POSTS_CACHE_KEY, PostListSchema);
  return cached && toLoaded(cached.data, cached.savedAt);
}

function readCachedUsers() {
  return readCache(USERS_CACHE_KEY, UserListSchema)?.data ?? [];
}

// The posts and the users of the page. The cache shows at once and the request updates it
// (stale-while-revalidate). The users load in the same request cycle, so Retry fetches
// both, but they only add names: a failure never blocks the posts.
export function usePosts() {
  // localStorage exists only in the browser. This makes the server render the Suspense
  // fallback, so the first render here reads the cache without a hydration mismatch.
  use(browser("The posts are read from the localStorage cache."));
  const [loaded, setLoaded] = useState<LoadedPosts | null>(readCachedPosts);
  const [request, setRequest] = useState<PostsRequest>(LOADING);
  const [users, setUsers] = useState<User[]>(readCachedUsers);
  // Bumped by reload to run the effect again.
  const [attempt, setAttempt] = useState(0);
  // The posts deleted since the current request started. Its response may have been read
  // before the delete, so they are left out of it.
  const deletedSinceRequest = useRef(new Set<number>());

  useEffect(() => {
    // Aborted on unmount or when a newer request starts: the request and its retries stop,
    // and a late response is ignored.
    const controller = new AbortController();
    const { signal } = controller;
    // A request that starts after a delete no longer gets the deleted post.
    deletedSinceRequest.current.clear();
    // The status line says the connection is slow, so the user does not reload the page
    // and throw away the request that is still trying.
    function showSlow() {
      if (signal.aborted) return;
      setRequest((current) => (current.status === "loading" ? { ...current, slow: true } : current));
    }
    fetchPosts({ signal, onRetry: showSlow }).then((result) => {
      if (signal.aborted) return;
      if (result.ok) {
        const deleted = deletedSinceRequest.current;
        const posts = result.data.filter((post) => !deleted.has(post.id));
        setLoaded({
          posts,
          // From the full response: the author of a deleted post stays in the filter, as
          // after any other delete.
          authorIds: result.data.map((post) => post.userId),
          savedAt: Date.now(),
        });
        setRequest({ status: "done" });
      } else {
        setRequest({ status: "error", message: result.message });
      }
    });
    // A failure keeps the names already loaded, or the "User N" fallback.
    fetchUsers({ signal }).then((result) => {
      if (signal.aborted || !result.ok) return;
      setUsers(result.data);
      writeCache(USERS_CACHE_KEY, result.data);
    });
    return () => controller.abort();
  }, [attempt]);

  // Every change to the posts, such as a delete, is saved for the next visit. A failed write
  // only means the next visit has no cache.
  useEffect(() => {
    if (loaded) writeCache(POSTS_CACHE_KEY, loaded.posts, loaded.savedAt);
  }, [loaded]);

  // The loaded posts stay visible while the request runs again.
  function reload() {
    setRequest(LOADING);
    setAttempt((current) => current + 1);
  }

  // Called once the server confirmed the delete. savedAt stays: the other posts are no
  // fresher than before.
  function removePost(id: number) {
    deletedSinceRequest.current.add(id);
    setLoaded(
      (current) => current && { ...current, posts: current.posts.filter((post) => post.id !== id) },
    );
  }

  return { loaded, request, users, reload, removePost };
}
