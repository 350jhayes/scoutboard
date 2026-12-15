import * as Sentry from "@sentry/nextjs";
import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Error tracking (Sentry), shared by the server, edge and browser setups. Fully off unless
 * NEXT_PUBLIC_SENTRY_DSN is set, so local runs, tests and CI send nothing. The DSN is not
 * a secret: it only lets clients submit events to this one project.
 *
 * Privacy: events carry a user id and role, never emails, names, cookies, headers or
 * request bodies (scrubEvent), and sendDefaultPii stays off.
 */

export const TRACES_SAMPLE_RATE = 0.1;

export function sentryOptions() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: TRACES_SAMPLE_RATE,
    sendDefaultPii: false,
    beforeSend: scrubEvent,
  };
}

/** Removes anything personal or secret before an event leaves the app. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  return event;
}

/** `/api/reports/64b7…/approve` → `/api/reports/:id/approve`, so events group by route. */
export function routePattern(pathname: string): string {
  return pathname.replace(/\/[a-f0-9]{24}(?=\/|$)/gi, "/:id");
}

/** Reports an unexpected API failure (a 500) with its route and who hit it. */
export function reportApiError(
  error: unknown,
  context: { method: string; pathname: string; user: { id: string; role: string } | null },
): void {
  Sentry.withScope((scope) => {
    scope.setTag("api.route", routePattern(context.pathname));
    scope.setTag("http.method", context.method);
    if (context.user) {
      scope.setUser({ id: context.user.id });
      scope.setTag("user.role", context.user.role);
    }
    Sentry.captureException(error);
  });
}

/**
 * Reports a failure that didn't fail the request (e.g. a live-update publish after a save
 * succeeded). Tagged with where it happened; no user details.
 */
export function reportBackgroundError(error: unknown, area: string): void {
  Sentry.withScope((scope) => {
    scope.setTag("area", area);
    Sentry.captureException(error);
  });
}
