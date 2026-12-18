export type ApiErrorCode = "INVALID_ID" | "NOT_FOUND" | "INTERNAL_ERROR";

export type ApiError = { error: { code: ApiErrorCode; message: string } };

// The data changes on every delete, and the offline cache lives in the client.
export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function jsonError(status: number, code: ApiErrorCode, message: string) {
  return Response.json({ error: { code, message } } satisfies ApiError, { status });
}

// Logs the real error on the server and sends the client a generic message,
// so database details never leak.
export function internalError(error: unknown) {
  console.error(error);
  return jsonError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}
