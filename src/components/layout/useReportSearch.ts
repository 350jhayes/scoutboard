"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { PaletteResultGroup } from "@/components/ui/CommandPalette";
import { apiGet } from "@/lib/api/client";
import { CONSENSUS_PRECISION, formatGrade } from "@/lib/grades";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import type { ReportSearchResult } from "@/lib/reports/queries";
import { REPORT_STATUS_LABELS } from "@/lib/reports/status";
import { SPORT_LABELS } from "@/lib/sport";

const MIN_QUERY_LENGTH = 2;

/** Live report results for the command palette, via GET /api/reports/search. */
export function useReportSearch(query: string, enabled: boolean): PaletteResultGroup {
  const router = useRouter();
  const term = useDebouncedValue(query.trim(), 200);
  const active = enabled && term.length >= MIN_QUERY_LENGTH;

  const { data, isFetching, isError } = useQuery({
    queryKey: ["reports", "search", term],
    queryFn: ({ signal }) =>
      apiGet<ReportSearchResult[]>(`/api/reports/search?q=${encodeURIComponent(term)}&limit=6`, {
        signal,
      }),
    enabled: active,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  return {
    heading: "Reports",
    loading: active && isFetching && !data,
    error: active && isError,
    items: active
      ? (data ?? []).map((r) => ({
          id: `report:${r.id}`,
          label: `${r.playerName} · ${r.authorName}`,
          group: "Reports",
          hint: `${r.position} · ${SPORT_LABELS[r.sport]} · ${REPORT_STATUS_LABELS[r.status]}${r.overall != null ? ` · ${formatGrade(r.overall, CONSENSUS_PRECISION)}` : ""}`,
          run: () => router.push(`/reports/${r.id}` as Route),
        }))
      : [],
  };
}
