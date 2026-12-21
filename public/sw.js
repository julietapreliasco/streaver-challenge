// Service worker for the app shell: it lets /posts open with no connection.
//
// It caches the page, not the data. The posts and users come from the localStorage cache
// and deletes go through the outbox, so /api/* never passes through here.
//
// - Navigations to / and /posts: network first, with a timeout. With no answer, the cached
//   /posts is served (whatever the ?userId=, the page reads it on the client).
// - /_next/static/*: cache first. The file names carry a content hash, so they never change.
// - Anything else: not handled, the browser fetches it as usual.
//
// Change the version to drop every cached file when this file changes. Rebuilds without a
// change here keep the old hashed files: they are small and only used locally.

// The registration component clears caches with this prefix in development.
const CACHE_PREFIX = "shell-";
const CACHE = `${CACHE_PREFIX}v1`;
const SHELL = "/posts";
// Past this, a slow network loses to the cached shell; the fresh page still updates the cache.
const NAVIGATION_TIMEOUT_MS = 4000;

const ASSET_PATTERN = /\/_next\/static\/[^"'\s)\\]+/g;

// Caches /posts and every hashed file its HTML references (scripts, CSS and preloaded
// fonts). The first visit fetched them before this worker existed, so they are fetched
// again here: one online visit is enough to open the app offline later.
async function precacheShell() {
  const cache = await caches.open(CACHE);
  const response = await fetch(SHELL, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not fetch ${SHELL}: ${response.status}`);
  const html = await response.clone().text();
  await cache.put(SHELL, response);
  // Only the page is required. A file the pattern got wrong must not fail every install;
  // a real file that fails here is cached the first time the page asks for it.
  const assets = [...new Set(html.match(ASSET_PATTERN) ?? [])];
  await Promise.allSettled(assets.map((asset) => cache.add(asset)));
}

// Saves a response without delaying it: the page streams to the browser while the copy is
// written, and a failed write never turns a good response into an error.
function cacheInBackground(event, key, response) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.put(key, response))
      .catch(() => {}),
  );
}

self.addEventListener("install", (event) => {
  // A failed precache fails the install, and the browser tries again on the next visit.
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const old = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE);
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

function isCacheableShell(response) {
  return response.ok && response.type === "basic" && !response.redirected;
}

async function handleNavigation(event, url) {
  const network = fetch(event.request).then((response) => {
    if (url.pathname === SHELL && isCacheableShell(response)) {
      cacheInBackground(event, SHELL, response.clone());
    }
    return response;
  });
  // Keeps the worker alive until the network answers, so the fresh page is still cached
  // when the cached copy answered first.
  event.waitUntil(network.catch(() => {}));

  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS));
  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
  } catch {
    // No network: fall back to the cache below.
  }

  const cached = await caches.match(SHELL);
  if (cached) {
    // / redirects to /posts on the server; offline, the redirect is answered here, keeping
    // the query as the server does.
    return url.pathname === SHELL ? cached : Response.redirect(new URL(SHELL + url.search, url), 307);
  }
  // Nothing cached yet: keep waiting for the network, or fail as the browser would.
  return network;
}

async function handleStatic(event) {
  const cached = await caches.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) cacheInBackground(event, event.request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && (url.pathname === "/" || url.pathname === SHELL)) {
    event.respondWith(handleNavigation(event, url));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleStatic(event));
  }
});
