import { z } from "zod";
import { GRADE_MAX, GRADE_MIN } from "@/lib/grades";
import {
  CLASS_YEARS,
  DRAFT_ROUNDS,
  LIST_MEASUREMENT,
  isPositionFor,
  measurementDef,
  type ClassYear,
} from "@/lib/players/config";
import { DEFAULT_SPORT, SPORT_VALUES, type Sport } from "@/lib/sport";

export const SORT_KEYS = [
  "grade",
  "name",
  "position",
  "school",
  "class",
  "height",
  "weight",
  "measure",
  "round",
] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

export const DEFAULT_SORT: SortKey = "grade";
export const PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 50;

/** The direction a column sorts in when first clicked ("best first"). */
export function defaultDirFor(sort: SortKey, sport: Sport): SortDir {
  switch (sort) {
    case "grade":
    case "height":
    case "weight":
      return "desc";
    case "measure":
      return measurementDef(sport, LIST_MEASUREMENT[sport])?.lowerIsBetter ? "asc" : "desc";
    default:
      return "asc";
  }
}

export type PlayerFilters = {
  sport: Sport;
  q?: string;
  position?: string;
  classYear?: ClassYear;
  round?: number;
  minGrade?: number;
  sort: SortKey;
  dir: SortDir;
  page: number;
};

/** URL/query-string shape. Strict: the API answers 400 for bad values. */
export const playerQuerySchema = z.object({
  sport: z.enum(SPORT_VALUES).optional(),
  q: z.string().trim().max(60).optional(),
  pos: z.string().trim().toUpperCase().max(5).optional(),
  class: z.enum(CLASS_YEARS).optional(),
  round: z.coerce.number().int().min(1).max(7).optional(),
  minGrade: z.coerce.number().min(GRADE_MIN).max(GRADE_MAX).optional(),
  sort: z.enum(SORT_KEYS).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
});

export type PlayerQuery = z.infer<typeof playerQuerySchema>;

/** API variant: also validates position against the sport, and accepts a page size. */
export const playerApiQuerySchema = playerQuerySchema
  .extend({ limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional() })
  .superRefine((query, ctx) => {
    if (query.pos && !isPositionFor(query.sport ?? DEFAULT_SPORT, query.pos)) {
      ctx.addIssue({ code: "custom", path: ["pos"], message: "Unknown position for this sport" });
    }
  });

/**
 * Lenient parse for pages: a hand-edited or stale URL never errors. Each param is
 * validated on its own and invalid ones are simply ignored.
 */
export function parsePlayerQuery(
  params: Record<string, string | string[] | undefined>,
): PlayerQuery {
  const out: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(playerQuerySchema.shape)) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value === undefined || value === "") continue;
    const result = schema.safeParse(value);
    if (result.success && result.data !== undefined) out[key] = result.data;
  }
  return out as PlayerQuery;
}

/** Applies the sport, defaults and cross-field rules (position and round must fit the sport). */
export function toFilters(
  query: PlayerQuery,
  sport: Sport = query.sport ?? DEFAULT_SPORT,
): PlayerFilters {
  const sort = query.sort ?? DEFAULT_SORT;
  return {
    sport,
    q: query.q || undefined,
    position: query.pos && isPositionFor(sport, query.pos) ? query.pos : undefined,
    classYear: query.class,
    round: query.round && query.round <= DRAFT_ROUNDS[sport] ? query.round : undefined,
    minGrade: query.minGrade,
    sort,
    dir: query.dir ?? defaultDirFor(sort, sport),
    page: query.page ?? 1,
  };
}

/** Serializes filters back to a query string, leaving out defaults so URLs stay short. */
export function filtersToSearchParams(
  filters: PlayerFilters,
  overrides: Partial<PlayerFilters> = {},
): URLSearchParams {
  const f = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.position) params.set("pos", f.position);
  if (f.classYear) params.set("class", f.classYear);
  if (f.round) params.set("round", String(f.round));
  if (f.minGrade) params.set("minGrade", String(f.minGrade));
  if (f.sort !== DEFAULT_SORT) params.set("sort", f.sort);
  if (f.dir !== defaultDirFor(f.sort, f.sport)) params.set("dir", f.dir);
  if (f.page > 1) params.set("page", String(f.page));
  return params;
}

export function hasActiveFilters(filters: PlayerFilters): boolean {
  return Boolean(
    filters.q || filters.position || filters.classYear || filters.round || filters.minGrade,
  );
}
