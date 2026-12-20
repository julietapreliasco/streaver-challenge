// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCache, writeCache } from "@/lib/cache";
import { POSTS_CACHE_KEY, PostListSchema, type Post } from "@/lib/posts";
import { USERS_CACHE_KEY, UserListSchema, type User } from "@/lib/users";
import { PostsView } from "./posts-view";

// useSearchParams reads the jsdom URL and re-renders on popstate. Next.js does the same
// for pushState, which the beforeEach below emulates.
vi.mock(import("next/navigation"), async (importOriginal) => {
  const { ReadonlyURLSearchParams } = await importOriginal();
  const { useSyncExternalStore } = await import("react");
  function subscribe(onChange: () => void) {
    window.addEventListener("popstate", onChange);
    return () => window.removeEventListener("popstate", onChange);
  }
  return {
    useSearchParams: () =>
      new ReadonlyURLSearchParams(
        useSyncExternalStore(subscribe, () => window.location.search),
      ),
  };
});

const POSTS: Post[] = [
  { id: 1, userId: 1, title: "First post", body: "First body" },
  { id: 2, userId: 2, title: "Second post", body: "Second body" },
];

// User 3 has no posts.
const USERS: User[] = [
  { id: 1, name: "Leanne Graham" },
  { id: 2, name: "Ervin Howell" },
  { id: 3, name: "Clementine Bauch" },
];

type Reply = Response | Error;

// Answers /api/posts and the DELETE requests with the given replies in order, and /api/users
// with a fresh reply each time. A pending promise holds the request until the test resolves it.
function mockApi(
  posts: (Reply | Promise<Reply>)[],
  users: () => Reply = () => Response.json(USERS),
  deletes: Reply[] = [],
) {
  const queue = [...posts];
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    let reply: Reply | undefined;
    if (init?.method === "DELETE") reply = deletes.shift();
    else if (input === "/api/users") reply = users();
    else reply = await queue.shift();
    if (reply === undefined) throw new Error(`Unexpected request to ${String(input)}`);
    if (reply instanceof Error) throw reply;
    return reply;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function postRequests(fetchMock: ReturnType<typeof mockApi>) {
  return fetchMock.mock.calls.filter(([input]) => input === "/api/posts").length;
}

function offline() {
  return new TypeError("Failed to fetch");
}

function serverError() {
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}

// A GET is tried three times, so a failure needs one reply per attempt.
function threeTimes(reply: () => Reply) {
  return [reply(), reply(), reply()];
}

// Fake timers that still move with real time, so findBy and waitFor keep working.
function useRetryTimers() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
}

// Moves past the 1 s and 2 s waits between the GET attempts.
async function skipRetryWaits() {
  await act(() => vi.advanceTimersByTimeAsync(3_000));
}

function deleted() {
  return new Response(null, { status: 204 });
}

function deleteButton(title: string) {
  return screen.getByRole("button", { name: `Delete post: ${title}` });
}

// Confirms the delete and waits for the request to finish, whatever its result.
async function deletePostByTitle(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(deleteButton(title));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Deleting…" })).toBeNull());
}

// What a browser does on Escape: keydown, then a cancelable cancel event, then close.
function pressEscape(dialog: HTMLDialogElement) {
  if (!fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" })) return;
  if (!fireEvent(dialog, new Event("cancel", { cancelable: true }))) return;
  dialog.close();
}

function authorSelect() {
  return screen.getByRole<HTMLSelectElement>("combobox", { name: "Author" });
}

beforeEach(() => {
  // The cache would carry posts from one test into the next.
  localStorage.clear();
  window.history.replaceState(null, "", "/posts");
  const pushState = window.history.pushState.bind(window.history);
  vi.spyOn(window.history, "pushState").mockImplementation((...args) => {
    pushState(...args);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PostsView", () => {
  it("shows a loading state while the posts load", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(() => new Promise(() => {})));

    render(<PostsView />);

    expect(screen.getByRole("status").textContent).toBe("Loading posts…");
    expect(screen.queryByRole("article")).toBeNull();
    expect(authorSelect().disabled).toBe(true);
  });

  it("shows a card for each post with its author", async () => {
    const fetchMock = mockApi([Response.json(POSTS)]);

    render(<PostsView />);

    const cards = await screen.findAllByRole("article");
    expect(cards).toHaveLength(2);
    expect(screen.getByRole("status").textContent).toBe("2 posts");
    expect(screen.getByRole("heading", { name: "First post" })).toBeDefined();
    expect(screen.getByText("Second body")).toBeDefined();
    expect(await within(cards[0]).findByText("Leanne Graham")).toBeDefined();
    expect(within(cards[1]).getByText("Ervin Howell")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith("/api/posts", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith("/api/users", expect.anything());
  });

  it("keeps the posts and the filter working when the users fail to load", async () => {
    mockApi([Response.json(POSTS)], () => new TypeError("Failed to fetch"));
    const user = userEvent.setup();

    render(<PostsView />);

    const cards = await screen.findAllByRole("article");
    expect(within(cards[0]).getByText("User 1")).toBeDefined();
    await user.selectOptions(authorSelect(), "User 2");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Second post" })).toBeDefined();
  });

  it("applies the author filter from the initial URL", async () => {
    window.history.replaceState(null, "", "/posts?userId=2");
    mockApi([Response.json(POSTS)]);

    render(<PostsView />);

    const cards = await screen.findAllByRole("article");
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByRole("heading", { name: "Second post" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("1 of 2 posts");
    expect(authorSelect().value).toBe("2");
  });

  it("filters the posts and updates the URL when an author is picked", async () => {
    mockApi([Response.json(POSTS)]);
    const user = userEvent.setup();

    render(<PostsView />);
    await screen.findAllByRole("article");
    await screen.findByRole("option", { name: "Ervin Howell" });

    await user.selectOptions(authorSelect(), "Ervin Howell");
    expect(window.location.search).toBe("?userId=2");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Second post" })).toBeDefined();

    await user.selectOptions(authorSelect(), "All authors");
    expect(window.location.search).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("counts a single filtered post in the singular", async () => {
    window.history.replaceState(null, "", "/posts?userId=1");
    mockApi([Response.json([POSTS[0]])]);

    render(<PostsView />);

    expect(await screen.findAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("1 of 1 post");
  });

  it.each(["abc", "0", "-1", "1.5", "99"])("shows every post when userId is %j", async (userId) => {
    window.history.replaceState(null, "", `/posts?userId=${userId}`);
    mockApi([Response.json(POSTS)]);

    render(<PostsView />);

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(authorSelect().value).toBe("");
  });

  it("shows an empty state for an author with no posts", async () => {
    window.history.replaceState(null, "", "/posts?userId=3");
    mockApi([Response.json(POSTS)]);
    const user = userEvent.setup();

    render(<PostsView />);

    expect(await screen.findByRole("heading", { name: "No posts by Clementine Bauch" })).toBeDefined();
    expect(screen.queryByRole("article")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Show all posts" }));
    expect(window.location.search).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(2);
    // The button is gone, so the focus moves to the filter instead of the top of the page.
    expect(document.activeElement).toBe(authorSelect());
  });

  it("shows an empty state when there are no posts", async () => {
    mockApi([Response.json([])]);

    render(<PostsView />);

    expect(await screen.findByRole("heading", { name: "No posts yet" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("0 posts");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("loads the posts again when the user reloads the empty state", async () => {
    const fetchMock = mockApi([Response.json([]), Response.json(POSTS)]);
    const user = userEvent.setup();

    render(<PostsView />);
    await user.click(await screen.findByRole("button", { name: "Reload" }));

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(postRequests(fetchMock)).toBe(2);
  });

  it("says the connection is slow while it retries, then shows the posts", async () => {
    useRetryTimers();
    mockApi([offline(), Response.json(POSTS)]);

    render(<PostsView />);

    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("Slow connection, still trying…"),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    await skipRetryWaits();
    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("status").textContent).toBe("2 posts");
  });

  it("shows the API error message when every attempt fails", async () => {
    useRetryTimers();
    mockApi(threeTimes(serverError));

    render(<PostsView />);
    await skipRetryWaits();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load posts");
    expect(alert.textContent).toContain("Something went wrong. Please try again.");
    expect(screen.getByRole("status").textContent).toBe("Posts unavailable");
  });

  it("shows a generic error when a failed response has no error body", async () => {
    useRetryTimers();
    mockApi(threeTimes(() => new Response("<html>Bad gateway</html>", { status: 502 })));

    render(<PostsView />);
    await skipRetryWaits();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load the posts (HTTP 502).");
  });

  it("shows a connection error when the network fails", async () => {
    useRetryTimers();
    mockApi(threeTimes(offline));

    render(<PostsView />);
    await skipRetryWaits();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Can't reach the server.");
  });

  it("shows an error when the response is not a list of posts", async () => {
    mockApi([Response.json([{ id: 1, title: "No body or userId" }])]);

    render(<PostsView />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("unexpected response");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("loads the posts again when the user retries after an error", async () => {
    useRetryTimers();
    const fetchMock = mockApi([...threeTimes(offline), Response.json(POSTS)]);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(<PostsView />);
    await skipRetryWaits();
    await user.click(await screen.findByRole("button", { name: "Retry" }));

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(postRequests(fetchMock)).toBe(4);
  });

  it("shows when the browser goes offline and back online", async () => {
    mockApi([Response.json(POSTS)]);
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);

    render(<PostsView />);
    await screen.findAllByRole("article");
    expect(screen.queryByText("You're offline")).toBeNull();

    onLine.mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByText("You're offline")).toBeDefined();

    onLine.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByText("You're offline")).toBeNull();
  });

  describe("offline cache", () => {
    const SAVED_AT = new Date(2026, 11, 18, 9, 30).getTime();

    function status() {
      return screen.getByRole("status").textContent;
    }

    it("shows the cached posts at once, then the server's", async () => {
      writeCache(POSTS_CACHE_KEY, [POSTS[0]], SAVED_AT);
      mockApi([Response.json(POSTS)]);

      render(<PostsView />);

      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(status()).toBe("1 post · Updating…");
      await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
      expect(status()).toBe("2 posts");
    });

    it("keeps the cached posts visible with the last update time when the refresh fails", async () => {
      useRetryTimers();
      writeCache(POSTS_CACHE_KEY, POSTS, SAVED_AT);
      const retry = Promise.withResolvers<Reply>();
      const fetchMock = mockApi([...threeTimes(offline), retry.promise]);
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      render(<PostsView />);
      await waitFor(() => expect(status()).toBe("2 posts · Slow connection, still trying…"));
      await skipRetryWaits();

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("Couldn't refresh the posts.");
      expect(alert.textContent).toContain("Can't reach the server.");
      expect(alert.textContent).toContain(
        `Last updated ${new Date(SAVED_AT).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`,
      );
      expect(screen.getAllByRole("article")).toHaveLength(2);
      expect(status()).toBe("2 posts");

      await user.click(within(alert).getByRole("button", { name: "Retry" }));
      // The posts stay while the request runs again, and the focus does not fall to the page.
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getAllByRole("article")).toHaveLength(2);
      expect(status()).toBe("2 posts · Updating…");
      expect(document.activeElement).toBe(authorSelect());

      retry.resolve(Response.json([POSTS[1]]));
      await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
      expect(postRequests(fetchMock)).toBe(4);
    });

    it("saves the posts and the users, so the next visit shows them without a connection", async () => {
      mockApi([Response.json(POSTS)]);
      const { unmount } = render(<PostsView />);
      await screen.findByRole("option", { name: "Leanne Graham" });
      unmount();

      mockApi([offline()], () => offline());
      render(<PostsView />);

      const cards = screen.getAllByRole("article");
      expect(cards).toHaveLength(2);
      expect(within(cards[0]).getByText("Leanne Graham")).toBeDefined();
      expect(authorSelect().disabled).toBe(false);
    });

    it("discards a corrupt cache and loads the posts from the server", async () => {
      localStorage.setItem(POSTS_CACHE_KEY, "{broken");
      localStorage.setItem(USERS_CACHE_KEY, JSON.stringify({ version: 1, savedAt: 1, data: [{ id: "x" }] }));
      mockApi([Response.json(POSTS)]);

      render(<PostsView />);

      expect(status()).toBe("Loading posts…");
      expect(screen.queryByRole("article")).toBeNull();
      expect(await screen.findAllByRole("article")).toHaveLength(2);
      expect(readCache(POSTS_CACHE_KEY, PostListSchema)?.data).toEqual(POSTS);
      await waitFor(() => expect(readCache(USERS_CACHE_KEY, UserListSchema)?.data).toEqual(USERS));
    });

    it("keeps a deleted post away when an older refresh answers after the delete", async () => {
      writeCache(POSTS_CACHE_KEY, POSTS, SAVED_AT);
      // The refresh read the posts before the delete, so it still has the first one.
      const refresh = Promise.withResolvers<Reply>();
      mockApi([refresh.promise], undefined, [deleted()]);
      const user = userEvent.setup();

      render(<PostsView />);
      await deletePostByTitle(user, "First post");
      expect(screen.getAllByRole("article")).toHaveLength(1);

      refresh.resolve(Response.json(POSTS));
      await waitFor(() => expect(status()).toBe("1 post"));
      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(readCache(POSTS_CACHE_KEY, PostListSchema)?.data).toEqual([POSTS[1]]);
    });

    it("removes a deleted post from the cache", async () => {
      mockApi([Response.json(POSTS)], undefined, [deleted()]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await deletePostByTitle(user, "First post");

      expect(readCache(POSTS_CACHE_KEY, PostListSchema)?.data).toEqual([POSTS[1]]);
    });
  });

  describe("deleting a post", () => {
    it("keeps the author filter after deleting their last post when the users failed to load", async () => {
      window.history.replaceState(null, "", "/posts?userId=2");
      mockApi([Response.json(POSTS)], () => new TypeError("Failed to fetch"), [deleted()]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await deletePostByTitle(user, "Second post");

      expect(await screen.findByRole("heading", { name: "No posts by User 2" })).toBeDefined();
      expect(authorSelect().value).toBe("2");
    });

    it("removes the card after the server confirms and moves the focus to the next card", async () => {
      const fetchMock = mockApi([Response.json(POSTS)], undefined, [deleted()]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await deletePostByTitle(user, "First post");

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/posts/1",
        expect.objectContaining({ method: "DELETE" }),
      );
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("heading", { name: "First post" })).toBeNull();
      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(screen.getByRole("status").textContent).toBe("1 post");
      expect(document.activeElement).toBe(deleteButton("Second post"));
    });

    it("moves the focus to the previous card after deleting the last one", async () => {
      mockApi([Response.json(POSTS)], undefined, [deleted()]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await deletePostByTitle(user, "Second post");

      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(document.activeElement).toBe(deleteButton("First post"));
    });

    it("keeps the card and returns the focus to its button when the user cancels", async () => {
      const fetchMock = mockApi([Response.json(POSTS)]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await user.click(deleteButton("First post"));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getAllByRole("article")).toHaveLength(2);
      expect(document.activeElement).toBe(deleteButton("First post"));
      expect(fetchMock).not.toHaveBeenCalledWith("/api/posts/1", expect.anything());
    });

    it("returns the focus to the card's button when the user presses Escape", async () => {
      mockApi([Response.json(POSTS)]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await user.click(deleteButton("Second post"));
      pressEscape(screen.getByRole<HTMLDialogElement>("dialog"));

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(deleteButton("Second post"));
    });

    it("keeps the card when the delete fails", async () => {
      mockApi([Response.json(POSTS)], undefined, [
        Response.json(
          { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
          { status: 500 },
        ),
      ]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findAllByRole("article");
      await deletePostByTitle(user, "First post");

      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByRole("alert").textContent).toContain("Something went wrong.");
      expect(screen.getAllByRole("article")).toHaveLength(2);
    });

    it("shows the author's empty state and focuses the filter after deleting their last post", async () => {
      window.history.replaceState(null, "", "/posts?userId=2");
      mockApi([Response.json(POSTS)], undefined, [deleted()]);
      const user = userEvent.setup();

      render(<PostsView />);
      await screen.findByRole("option", { name: "Ervin Howell" });
      await deletePostByTitle(user, "Second post");

      expect(screen.getByRole("heading", { name: "No posts by Ervin Howell" })).toBeDefined();
      expect(screen.getByRole("status").textContent).toBe("0 of 1 post");
      expect(document.activeElement).toBe(authorSelect());
    });
  });
});
