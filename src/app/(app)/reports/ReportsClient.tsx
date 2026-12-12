"use client";

import type { Route } from "next";
import Link from "next/link";
import { useCallback } from "react";
import { ReportsTable } from "@/components/reports/ReportsTable";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";
import { useUrlUpdater } from "@/lib/hooks/useUrlUpdater";
import {
  REPORT_SORT_KEYS,
  reportFiltersToSearchParams,
  type ReportFilters,
  type ReportSortKey,
  type ReportView,
} from "@/lib/reports/filters";
import type { ReportListResult } from "@/lib/reports/queries";
import {
  REPORT_STATUS_LABELS,
  REPORT_STATUS_VALUES,
  type ReportStatus,
} from "@/lib/reports/status";

const VIEW_LABELS: Record<ReportView, string> = {
  all: "All reports",
  mine: "My reports",
  queue: "Review queue",
};

const EMPTY: Record<ReportView, { title: string; description: string }> = {
  all: {
    title: "No reports yet",
    description: "Scouting reports for this sport will appear here.",
  },
  mine: {
    title: "You haven't written any reports",
    description: "Open a player and start a report.",
  },
  queue: { title: "Queue is clear", description: "No reports are waiting for your review." },
};

function href(filters: ReportFilters, overrides: Partial<ReportFilters>): Route {
  const qs = reportFiltersToSearchParams(filters, overrides).toString();
  return `/reports${qs ? `?${qs}` : ""}` as Route;
}

/** View tabs, status filter, sortable table and pagination. URL is the source of truth. */
export function ReportsClient({
  filters,
  result,
  views,
  queueCount,
  now,
}: {
  filters: ReportFilters;
  result: ReportListResult;
  views: ReportView[];
  queueCount: number | null;
  now: string;
}) {
  const { navigate, isPending } = useUrlUpdater();
  const update = useCallback(
    (patch: Partial<ReportFilters>) =>
      navigate(reportFiltersToSearchParams(filters, { page: 1, ...patch })),
    [filters, navigate],
  );
  const filtered = filters.status !== undefined;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <nav aria-label="Report views" className="flex gap-1 border-b border-line">
          {views.map((view) => {
            const current = view === filters.view;
            return (
              <Link
                key={view}
                href={href(filters, { view, status: undefined, page: 1 })}
                aria-current={current ? "page" : undefined}
                scroll={false}
                className={cn(
                  "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors",
                  current
                    ? "border-accent text-fg"
                    : "border-transparent text-fg-muted hover:text-fg",
                )}
              >
                {VIEW_LABELS[view]}
                {view === "queue" && queueCount !== null && queueCount > 0 && (
                  <span className="rounded bg-warning px-1.5 text-[11px] font-semibold text-fg-inverse tabular-nums">
                    {queueCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        {filters.view !== "queue" && (
          <Select
            label="Status"
            placeholder="Any status"
            value={filters.status ?? ""}
            onChange={(e) =>
              update({ status: (e.target.value || undefined) as ReportStatus | undefined })
            }
            options={REPORT_STATUS_VALUES.map((s) => ({
              value: s,
              label: REPORT_STATUS_LABELS[s],
            }))}
          />
        )}
      </div>

      <div
        aria-busy={isPending || undefined}
        className={cn("transition-opacity", isPending && "opacity-60")}
      >
        <ReportsTable
          caption="Scouting reports"
          items={result.items}
          now={now}
          sort={{ key: filters.sort, direction: filters.dir }}
          onSortChange={(sort) =>
            update(
              sort && (REPORT_SORT_KEYS as readonly string[]).includes(sort.key)
                ? { sort: sort.key as ReportSortKey, dir: sort.direction }
                : { sort: "updated", dir: "desc" },
            )
          }
          empty={
            filtered
              ? {
                  title: "No reports match",
                  description: "Try a different status.",
                  action: (
                    <Link
                      href={href(filters, { status: undefined, page: 1 })}
                      className="text-sm text-accent hover:underline"
                    >
                      Clear filter
                    </Link>
                  ),
                }
              : EMPTY[filters.view]
          }
        />
      </div>
      <Pagination
        label="Reports pages"
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        pageSize={result.pageSize}
        hrefFor={(page) => href(filters, { page })}
      />
    </div>
  );
}
