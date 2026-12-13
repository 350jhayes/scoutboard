"use client";

import { useCallback } from "react";
import { PlayersFilters } from "@/app/(app)/players/PlayersFilters";
import { PlayersTable } from "@/app/(app)/players/PlayersTable";
import { Pagination } from "@/components/ui/Pagination";
import { cn } from "@/lib/cn";
import { useUrlUpdater } from "@/lib/hooks/useUrlUpdater";
import { filtersToSearchParams, type PlayerFilters } from "@/lib/players/filters";
import type { PlayerListResult } from "@/lib/players/queries";

/** Owns URL updates for the players list; the server re-renders with new data. */
export function PlayersClient({
  filters,
  result,
}: {
  filters: PlayerFilters;
  result: PlayerListResult;
}) {
  const { navigate, isPending } = useUrlUpdater();

  // Any filter or sort change goes back to page 1.
  const update = useCallback(
    (patch: Partial<PlayerFilters>) =>
      navigate(filtersToSearchParams(filters, { page: 1, ...patch })),
    [filters, navigate],
  );

  return (
    <div className="space-y-3">
      <PlayersFilters filters={filters} onChange={update} />
      <div
        aria-busy={isPending || undefined}
        className={cn("transition-opacity", isPending && "opacity-60")}
      >
        <PlayersTable filters={filters} items={result.items} onChange={update} />
      </div>
      <Pagination
        label="Players pages"
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        pageSize={result.pageSize}
        hrefFor={(page) => {
          const qs = filtersToSearchParams(filters, { page }).toString();
          return `/players${qs ? `?${qs}` : ""}`;
        }}
      />
    </div>
  );
}
