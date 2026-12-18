// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Post } from "@/lib/posts";
import { PostsView } from "./posts-view";

const POSTS: Post[] = [
  { id: 1, userId: 1, title: "First post", body: "First body" },
  { id: 2, userId: 2, title: "Second post", body: "Second body" },
];

function mockFetch(...responses: Array<Response | Error>) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) {
    if (response instanceof Error) {
      fetchMock.mockRejectedValueOnce(response);
    } else {
      fetchMock.mockResolvedValueOnce(response);
    }
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PostsView", () => {
  it("shows a loading state while the posts load", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(() => new Promise(() => {})));

    render(<PostsView />);

    expect(screen.getByRole("status").textContent).toBe("Loading posts…");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("shows a card for each post", async () => {
    const fetchMock = mockFetch(Response.json(POSTS));

    render(<PostsView />);

    const cards = await screen.findAllByRole("article");
    expect(cards).toHaveLength(2);
    expect(screen.getByRole("status").textContent).toBe("2 posts");
    expect(screen.getByRole("heading", { name: "First post" })).toBeDefined();
    expect(screen.getByText("Second body")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith("/api/posts");
  });

  it("shows an empty state when there are no posts", async () => {
    mockFetch(Response.json([]));

    render(<PostsView />);

    expect(await screen.findByRole("heading", { name: "No posts yet" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("0 posts");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("loads the posts again when the user reloads the empty state", async () => {
    const fetchMock = mockFetch(Response.json([]), Response.json(POSTS));
    const user = userEvent.setup();

    render(<PostsView />);
    await user.click(await screen.findByRole("button", { name: "Reload" }));

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows the API error message when the request fails", async () => {
    mockFetch(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
        { status: 500 },
      ),
    );

    render(<PostsView />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load posts");
    expect(alert.textContent).toContain("Something went wrong. Please try again.");
    expect(screen.getByRole("status").textContent).toBe("Posts unavailable");
  });

  it("shows a generic error when a failed response has no error body", async () => {
    mockFetch(new Response("<html>Bad gateway</html>", { status: 502 }));

    render(<PostsView />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load the posts (HTTP 502).");
  });

  it("shows a connection error when the network fails", async () => {
    mockFetch(new TypeError("Failed to fetch"));

    render(<PostsView />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Can't reach the server.");
  });

  it("shows an error when the response is not a list of posts", async () => {
    mockFetch(Response.json([{ id: 1, title: "No body or userId" }]));

    render(<PostsView />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("unexpected response");
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("loads the posts again when the user retries after an error", async () => {
    const fetchMock = mockFetch(new TypeError("Failed to fetch"), Response.json(POSTS));
    const user = userEvent.setup();

    render(<PostsView />);
    await user.click(await screen.findByRole("button", { name: "Retry" }));

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
