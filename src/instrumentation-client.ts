import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/observability";

// Browser error tracking. A no-op without NEXT_PUBLIC_SENTRY_DSN. No session replay.
Sentry.init(sentryOptions());

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
