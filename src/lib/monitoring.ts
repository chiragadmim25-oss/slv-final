import "server-only";

/**
 * Error monitoring hook.
 * TODO: Wire Sentry.captureException(error, { extra: context }) once SENTRY_DSN is configured.
 */
export function reportServerError(error: unknown, context?: Record<string, unknown>) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    JSON.stringify({
      level: "error",
      timestamp: new Date().toISOString(),
      message,
      context: context ?? {},
    }),
  );
}
