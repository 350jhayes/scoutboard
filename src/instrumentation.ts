import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/observability";

/**
 * Runs once when a server instance starts. Validating env here makes a bad deploy fail
 * loudly at boot rather than on the first request. Error tracking starts here too (a no-op
 * without NEXT_PUBLIC_SENTRY_DSN).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("@/lib/env");
    getEnv();
  }
  Sentry.init(sentryOptions());
}

/** Reports errors thrown while rendering server components, route handlers and the proxy. */
export const onRequestError = Sentry.captureRequestError;
