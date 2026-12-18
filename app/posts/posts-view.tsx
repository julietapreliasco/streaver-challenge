"use client";

import { useEffect, useState } from "react";
import { fetchPosts, type Post } from "@/lib/posts";
import { Button } from "./button";
import { PostCard, SkeletonCard } from "./post-card";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; posts: Post[] };

const SKELETON_CARDS = 6;

const LIST = "grid items-start gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3";
const STATE_BOX =
  "flex flex-col items-center gap-3 rounded-2xl bg-surface px-8 py-[72px] text-center";

function statusText(state: State) {
  if (state.status === "loading") return "Loading posts…";
  if (state.status === "error") return "Posts unavailable";
  return state.posts.length === 1 ? "1 post" : `${state.posts.length} posts`;
}

export function PostsView() {
  const [state, setState] = useState<State>({ status: "loading" });
  // Bumped by Retry and Reload to run the effect again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Ignores a response that arrives after unmount or after a newer request started.
    let ignore = false;
    fetchPosts().then((result) => {
      if (ignore) return;
      setState(
        result.ok
          ? { status: "success", posts: result.posts }
          : { status: "error", message: result.message },
      );
    });
    return () => {
      ignore = true;
    };
  }, [attempt]);

  function reload() {
    setState({ status: "loading" });
    setAttempt((current) => current + 1);
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold tracking-[0.06em] text-muted">STREAVER CHALLENGE</p>
        <h1 className="font-pixel text-4xl leading-[1.1] font-bold md:text-[44px]">Posts</h1>
        {/* Announces each change of state to screen readers. */}
        <p role="status" className="text-base text-muted">
          {statusText(state)}
        </p>
      </header>

      {state.status === "loading" && (
        <ul aria-hidden="true" className={LIST}>
          {Array.from({ length: SKELETON_CARDS }, (_, index) => (
            <li key={index}>
              <SkeletonCard />
            </li>
          ))}
        </ul>
      )}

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

      {state.status === "success" && state.posts.length === 0 && (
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

      {state.status === "success" && state.posts.length > 0 && (
        <ul className={LIST}>
          {state.posts.map((post) => (
            <li key={post.id}>
              <PostCard post={post} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
