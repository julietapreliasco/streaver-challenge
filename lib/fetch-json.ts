import { z } from "zod";

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export const CONNECTION_ERROR = "Can't reach the server. Check your connection and try again.";

export type FetchResult<T> = { ok: true; data: T } | { ok: false; message: string };

// Returns a result instead of throwing, so the view handles every failure the same way.
// The response is validated: a 200 with the wrong shape is an error, not a crash in the UI.
// `what` names the data in the error messages, such as "posts".
export async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  what: string,
): Promise<FetchResult<T>> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    return { ok: false, message: CONNECTION_ERROR };
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const apiError = ApiErrorSchema.safeParse(body);
    return {
      ok: false,
      message: apiError.success
        ? apiError.data.error.message
        : `Couldn't load the ${what} (HTTP ${response.status}).`,
    };
  }

  const data = schema.safeParse(body);
  if (!data.success) {
    return { ok: false, message: "The server sent an unexpected response. Please try again." };
  }
  return { ok: true, data: data.data };
}
