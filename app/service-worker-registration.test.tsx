// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ServiceWorkerRegistration } from "./service-worker-registration";

function stubServiceWorker() {
  const unregister = vi.fn(async () => true);
  const container = {
    register: vi.fn(async () => ({})),
    getRegistrations: vi.fn(async () => [{ unregister }, { unregister }]),
  };
  Object.defineProperty(navigator, "serviceWorker", { value: container, configurable: true });
  return { container, unregister };
}

// jsdom has no Cache Storage: only the calls the component makes.
function stubCaches(names: string[]) {
  const storage = {
    keys: vi.fn(async () => names),
    delete: vi.fn(async () => true),
  };
  Object.defineProperty(window, "caches", { value: storage, configurable: true });
  return storage;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "serviceWorker");
  Reflect.deleteProperty(window, "caches");
  Reflect.deleteProperty(document, "readyState");
});

describe("ServiceWorkerRegistration", () => {
  it("registers the service worker in production when the page has loaded", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { container, unregister } = stubServiceWorker();

    render(<ServiceWorkerRegistration />);

    // jsdom has finished loading the document, so registration does not wait for "load".
    await waitFor(() =>
      expect(container.register).toHaveBeenCalledWith("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      }),
    );
    expect(unregister).not.toHaveBeenCalled();
  });

  it("waits for the load event before registering", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { container } = stubServiceWorker();
    Object.defineProperty(document, "readyState", { value: "loading", configurable: true });

    render(<ServiceWorkerRegistration />);
    expect(container.register).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("load"));
    await waitFor(() => expect(container.register).toHaveBeenCalledTimes(1));
  });

  it("removes any earlier service worker and its caches outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { container, unregister } = stubServiceWorker();
    const storage = stubCaches(["shell-v1", "other-cache"]);

    render(<ServiceWorkerRegistration />);

    await waitFor(() => expect(storage.delete).toHaveBeenCalledWith("shell-v1"));
    expect(unregister).toHaveBeenCalledTimes(2);
    expect(storage.delete).not.toHaveBeenCalledWith("other-cache");
    expect(container.register).not.toHaveBeenCalled();
  });

  it("does nothing when the browser has no service workers", () => {
    vi.stubEnv("NODE_ENV", "production");

    expect(() => render(<ServiceWorkerRegistration />)).not.toThrow();
  });

  it("keeps the page working when registration fails", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { container } = stubServiceWorker();
    container.register.mockRejectedValueOnce(new Error("blocked"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    render(<ServiceWorkerRegistration />);

    await waitFor(() => expect(warn).toHaveBeenCalled());
  });
});
