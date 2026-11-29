/**
 * The backend's failure envelope `{ error: { code, message, details? } }` as a thrown value.
 * Shared by the server client and the browser client so code checks (CART_SHOP_CONFLICT,
 * PRICE_CHANGED…) work the same on both sides.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type PageMeta = { page: number; limit: number; total: number; totalPages: number };
export type Envelope<T> = { data: T; meta?: PageMeta };
export type FailureEnvelope = { error?: { code?: string; message?: string; details?: unknown } };

export function toApiError(status: number, json: unknown, fallback = "Something went wrong"): ApiError {
  const error = (json as FailureEnvelope | null)?.error;
  return new ApiError(status, error?.code ?? "INTERNAL_ERROR", error?.message ?? fallback, error?.details);
}

/** First field error from a VALIDATION_ERROR response, keyed by path. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return {};
  const errors: Record<string, string> = {};
  for (const issue of error.details as { path?: string; message?: string }[]) {
    if (issue.path && issue.message) errors[issue.path] ??= issue.message;
  }
  return errors;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}
