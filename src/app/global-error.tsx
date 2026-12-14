"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import "./globals.css";

/** Last-resort boundary for errors in the root layout itself. Must render <html>. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-7xl font-bold text-fg-subtle">500</p>
        <h1 className="mt-2 text-2xl">Something broke</h1>
        <p className="mt-2 text-sm text-fg-muted">ScoutBoard hit an unexpected error.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 h-9 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-fg"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
