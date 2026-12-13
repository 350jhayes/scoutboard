import { z } from "zod";
import { REPORT_STATUS_VALUES, type ReportStatus } from "@/lib/reports/status";
import { DEFAULT_SPORT, SPORT_VALUES, type Sport } from "@/lib/sport";

/**
 * Reports list filters. Same pattern as players: the URL is the source of truth, pages
 * parse it leniently, the API strictly, and both call listReports() in queries.ts.
 */

/** all: everything you can see · mine: you wrote it · queue: pending, waiting on you. */
export const REPORT_VIEWS = ["all", "mine", "queue"] as const;
export type ReportView = (typeof REPORT_VIEWS)[number];

export const REPORT_SORT_KEYS = ["updated", "overall", "player"] as const;
export type ReportSortKey = (typeof REPORT_SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

export const REPORT_PAGE_SIZE = 25;

export type ReportFilters = {
  sport: Sport;
  view: ReportView;
  status?: ReportStatus;
  sort: ReportSortKey;
  dir: SortDir;
  page: number;
};

export function defaultReportDir(sort: ReportSortKey): SortDir {
  return sort === "player" ? "asc" : "desc";
}

export const reportQuerySchema = z.object({
  sport: z.enum(SPORT_VALUES).optional(),
  view: z.enum(REPORT_VIEWS).optional(),
  status: z.enum(REPORT_STATUS_VALUES).optional(),
  sort: z.enum(REPORT_SORT_KEYS).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
});
export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Lenient parse for pages: invalid params are ignored, never an error. */
export function parseReportQuery(
  params: Record<string, string | string[] | undefined>,
): ReportQuery {
  const out: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(reportQuerySchema.shape)) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value === undefined || value === "") continue;
    const result = schema.safeParse(value);
    if (result.success && result.data !== undefined) out[key] = result.data;
  }
  return out as ReportQuery;
}

export function toReportFilters(
  query: ReportQuery,
  sport: Sport = query.sport ?? DEFAULT_SPORT,
): ReportFilters {
  const sort = query.sort ?? "updated";
  return {
    sport,
    view: query.view ?? "all",
    // The queue is pending reports by definition.
    status: query.view === "queue" ? undefined : query.status,
    sort,
    dir: query.dir ?? defaultReportDir(sort),
    page: query.page ?? 1,
  };
}

export function reportFiltersToSearchParams(
  filters: ReportFilters,
  overrides: Partial<ReportFilters> = {},
): URLSearchParams {
  const f = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (f.view !== "all") params.set("view", f.view);
  if (f.status) params.set("status", f.status);
  if (f.sort !== "updated") params.set("sort", f.sort);
  if (f.dir !== defaultReportDir(f.sort)) params.set("dir", f.dir);
  if (f.page > 1) params.set("page", String(f.page));
  return params;
}
