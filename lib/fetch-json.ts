import { z } from "zod";

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export const CONNECTION_ERROR = "Can't reach the server. Check your connection and try again.";
export const TIMEOUT_ERROR = "The server is taking too long to answer. Please try again.";

// A bad connection often hangs instead of failing, so every request gives up after this long.
export const REQUEST_TIMEOUT_MS = 8_000;
// The waits between GET attempts: three attempts in all.
const RETRY_DELAYS_MS = [1_000, 2_000];
// A GET never keeps the user waiting longer than this, whatever the retries.
const TOTAL_BUDGET_MS = 20_000;
// A retry runs only if it gets at least this long before the budget runs out.
const MIN_ATTEMPT_MS = 2_000;

export type RequestOutcome =
  | { kind: "response"; status: number; ok: boolean; body: unknown }
  | { kind: "timeout" }
  | { kind: "network" }
  | { kind: "aborted" };

type RequestOptions = { timeoutMs?: number; signal?: AbortSignal };

// One request with a timeout. It never throws: a timeout, a network error and a canceled
// request each come back as their own outcome.
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  { timeoutMs = REQUEST_TIMEOUT_MS, signal }: RequestOptions = {},
): Promise<RequestOutcome> {
  if (signal?.aborted) return { kind: "aborted" };

  const controller = new AbortController();
  let timedOut = false;
  // A timer instead of AbortSignal.timeout(): fake timers do not control that one in the tests.
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // The body is read inside the timeout too: a connection can stall halfway through it.
    const body: unknown = await response.json().catch(() => null);
    if (signal?.aborted) return { kind: "aborted" };
    if (timedOut) return { kind: "timeout" };
    return { kind: "response", status: response.status, ok: response.ok, body };
  } catch {
    if (signal?.aborted) return { kind: "aborted" };
    return timedOut ? { kind: "timeout" } : { kind: "network" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

// The message for a request that got no response.
export function noResponseMessage(kind: "timeout" | "network" | "aborted") {
  if (kind === "timeout") return TIMEOUT_ERROR;
  if (kind === "network") return CONNECTION_ERROR;
  return "The request was canceled.";
}

// The API's own message when the body has the error shape, or the fallback.
export function apiErrorMessage(body: unknown, fallback: string) {
  const apiError = ApiErrorSchema.safeParse(body);
  return apiError.success ? apiError.data.error.message : fallback;
}

// A 4xx or a response with the wrong shape would fail the same way again.
function isRetryable(outcome: RequestOutcome) {
  if (outcome.kind === "response") return outcome.status >= 500;
  return outcome.kind !== "aborted";
}

// Resolves after the delay, or as soon as the signal aborts.
function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

export type FetchResult<T> = { ok: true; data: T } | { ok: false; message: string };

export type FetchOptions = {
  // Aborts the request and stops the retries, such as when the view unmounts.
  signal?: AbortSignal;
  // Called before each retry, so the view can say the connection is slow.
  onRetry?: () => void;
};

// A GET that retries a network error, a timeout or a 5xx, within the total time budget.
// It returns a result instead of throwing, so the view handles every failure the same way.
// The response is validated: a 200 with the wrong shape is an error, not a crash in the UI.
// `what` names the data in the error messages, such as "posts".
export async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  what: string,
  { signal, onRetry }: FetchOptions = {},
): Promise<FetchResult<T>> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let outcome: RequestOutcome;
  for (let attempt = 0; ; attempt++) {
    const timeoutMs = Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now());
    outcome = await fetchWithTimeout(url, {}, { timeoutMs, signal });
    const delay = RETRY_DELAYS_MS[attempt];
    const fitsBudget = delay !== undefined && deadline - Date.now() - delay >= MIN_ATTEMPT_MS;
    if (!isRetryable(outcome) || !fitsBudget) break;
    onRetry?.();
    await wait(delay, signal);
  }

  if (outcome.kind !== "response") return { ok: false, message: noResponseMessage(outcome.kind) };
  if (!outcome.ok) {
    return {
      ok: false,
      message: apiErrorMessage(outcome.body, `Couldn't load the ${what} (HTTP ${outcome.status}).`),
    };
  }

  const data = schema.safeParse(outcome.body);
  if (!data.success) {
    return { ok: false, message: "The server sent an unexpected response. Please try again." };
  }
  return { ok: true, data: data.data };
}
