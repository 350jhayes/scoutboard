"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

/** Custom 500: shown when a page throws. `digest` matches the server log entry. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-7xl font-bold text-fg-subtle">500</p>
      <h1 className="mt-2 text-2xl">Something broke</h1>
      <p className="mt-2 max-w-sm text-sm text-fg-muted">
        An unexpected error occurred. Try again, and if it keeps happening, let us know.
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-xs text-fg-subtle">Error ID: {error.digest}</p>
      )}
      <Button variant="primary" className="mt-6" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
