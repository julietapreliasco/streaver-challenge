import { useEffect, useState } from "react";
import { fetchPosts, type Post } from "@/lib/posts";
import { fetchUsers, type User } from "@/lib/users";

export type PostsState =
  // slow is set once the first attempt fails and the request is retried.
  | { status: "loading"; slow: boolean }
  | { status: "error"; message: string }
  // authorIds comes from the posts as loaded, so an author stays in the filter after a
  // delete removes their last post, even when the users failed to load.
  | { status: "success"; posts: Post[]; authorIds: number[] };

const LOADING: PostsState = { status: "loading", slow: false };

// The posts and the users of the page. The users load in the same request cycle, so Retry
// fetches both, but they only add names: a failure never blocks the posts.
export function usePosts() {
  const [state, setState] = useState<PostsState>(LOADING);
  const [users, setUsers] = useState<User[]>([]);
  // Bumped by reload to run the effect again.
  const [attempt, setAttempt] = useState(0);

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

  // Called once the server confirmed the delete.
  function removePost(id: number) {
    setState((current) =>
      current.status === "success"
        ? { ...current, posts: current.posts.filter((post) => post.id !== id) }
        : current,
    );
  }

  return { state, users, reload, removePost };
}
