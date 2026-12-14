"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { PaletteResultGroup } from "@/components/ui/CommandPalette";
import { apiGet } from "@/lib/api/client";
import type { BoardSummary } from "@/lib/boards/queries";
import { isSearchPending } from "@/lib/hooks/searchPending";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { SPORT_LABELS } from "@/lib/sport";

const MIN_QUERY_LENGTH = 2;

/** Big boards matching the palette query by name, via GET /api/boards?q=. */
export function useBoardSearch(query: string, enabled: boolean): PaletteResultGroup {
  const router = useRouter();
  const typed = query.trim();
  const term = useDebouncedValue(typed, 200);
  const active = enabled && term.length >= MIN_QUERY_LENGTH;

  const { data, isFetching, isError } = useQuery({
    queryKey: ["boards", "search", term],
    queryFn: ({ signal }) =>
      apiGet<BoardSummary[]>(`/api/boards?q=${encodeURIComponent(term)}&limit=5`, { signal }),
    enabled: active,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  return {
    heading: "Boards",
    loading: isSearchPending({
      query: typed,
      term,
      enabled,
      isFetching,
      minLength: MIN_QUERY_LENGTH,
    }),
    error: active && isError,
    items: active
      ? (data ?? []).map((b) => ({
          id: `board:${b.id}`,
          label: b.name,
          group: "Boards",
          hint: `${SPORT_LABELS[b.sport]} · ${b.playerCount} players · ${b.ownerName}`,
          run: () => router.push(`/boards/${b.id}` as Route),
        }))
      : [],
  };
}
