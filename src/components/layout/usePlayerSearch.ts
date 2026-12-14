"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { PaletteResultGroup } from "@/components/ui/CommandPalette";
import { apiGet } from "@/lib/api/client";
import { CONSENSUS_PRECISION, formatGrade } from "@/lib/grades";
import { fullName } from "@/lib/players/format";
import type { PlayerSearchResult } from "@/lib/players/queries";
import { isSearchPending } from "@/lib/hooks/searchPending";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { SPORT_LABELS } from "@/lib/sport";

const MIN_QUERY_LENGTH = 2;

/** Live player results for the command palette, via GET /api/players/search. */
export function usePlayerSearch(query: string, enabled: boolean): PaletteResultGroup {
  const router = useRouter();
  const typed = query.trim();
  const term = useDebouncedValue(typed, 200);
  const active = enabled && term.length >= MIN_QUERY_LENGTH;

  const { data, isFetching, isError } = useQuery({
    queryKey: ["players", "search", term],
    queryFn: ({ signal }) =>
      apiGet<PlayerSearchResult[]>(`/api/players/search?q=${encodeURIComponent(term)}&limit=8`, {
        signal,
      }),
    enabled: active,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  return {
    heading: "Players",
    loading: isSearchPending({
      query: typed,
      term,
      enabled,
      isFetching,
      minLength: MIN_QUERY_LENGTH,
    }),
    error: active && isError,
    items: active
      ? (data ?? []).map((p) => ({
          id: `player:${p.id}`,
          label: fullName(p),
          group: "Players",
          hint: `${p.position} · ${SPORT_LABELS[p.sport]} · ${p.schoolAbbr}${p.grade != null ? ` · ${formatGrade(p.grade, CONSENSUS_PRECISION)}` : ""}`,
          run: () => router.push(`/players/${p.id}`),
        }))
      : [],
  };
}
