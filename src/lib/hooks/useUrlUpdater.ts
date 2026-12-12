"use client";

import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";

/**
 * Navigates to a new query string inside a transition, so the current page stays on
 * screen (dimmed via `isPending`) while the server renders the next one.
 */
export function useUrlUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const navigate = useCallback(
    (params: URLSearchParams) => {
      const qs = params.toString();
      startTransition(() => {
        router.replace(`${pathname}${qs ? `?${qs}` : ""}` as Route, { scroll: false });
      });
    },
    [pathname, router],
  );

  return { navigate, isPending };
}
