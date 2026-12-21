import type { Metadata } from "next";
import { Suspense } from "react";
import { PostsViewFallback } from "./posts-shell";
import { PostsView } from "./posts-view";

export const metadata: Metadata = {
  title: "Posts · Streaver Challenge",
};

// The posts are fetched on the client from /api/posts, so the page can keep data
// visible, retry and work offline in later steps. The server renders only the shell.
// PostsView reads the URL with useSearchParams, so Cache Components needs a Suspense
// boundary: the fallback is the prerendered shell.
export default function PostsPage() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-5 pt-10 pb-12 md:gap-10 md:px-16 md:pt-[72px] md:pb-24">
      <Suspense fallback={<PostsViewFallback />}>
        <PostsView />
      </Suspense>
    </main>
  );
}
