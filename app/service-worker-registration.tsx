"use client";

import { useEffect } from "react";

// The prefix of the caches public/sw.js creates.
const SHELL_CACHE_PREFIX = "shell-";

// Outside production: removes any worker and cache left by an earlier production build on
// this origin, so they never serve files that change on every edit.
async function removeShellWorker() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));
  if (!("caches" in window)) return;
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(SHELL_CACHE_PREFIX)).map((name) => caches.delete(name)),
  );
}

// Registers public/sw.js, which caches the app shell so /posts opens with no connection.
// Production only: in development the worker would cache files that change on every edit.
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      removeShellWorker().catch(() => {});
      return;
    }

    // The install fetches the page and its files again. Waiting for "load" keeps it from
    // competing with the first load on a slow connection.
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        // The app works without it; only opening the page offline is lost.
        .catch((error: unknown) => console.warn("Service worker registration failed", error));
    };
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
