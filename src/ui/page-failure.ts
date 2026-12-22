/** What a visitor reads when the database behind a page cannot be read. */
export const UNAVAILABLE_COPY = { heading: "Data temporarily unavailable", body: "The research record cannot be loaded right now. Please try again later." } as const;

/**
 * A short code for a failed read. The message is never logged: PostgreSQL and
 * Node put host names, ports and role names in it.
 */
export function pageFailureCode(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  if (typeof code === "string" && /^[A-Za-z0-9_]{2,40}$/.test(code)) return code;
  // pg reports its own connection and query timeouts without a code.
  if (typeof message === "string" && /timeout/i.test(message)) return "TIMEOUT";
  return error instanceof Error ? error.name : "UNKNOWN";
}

/** Writes the one log line for a page that could not be loaded. */
export function reportPageFailure(route: string, error: unknown): void {
  console.error(JSON.stringify({ event: "page_load_failed", route, code: pageFailureCode(error) }));
}
