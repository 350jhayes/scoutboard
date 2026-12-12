import { isValidObjectId, type PipelineStage } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { LIST_MEASUREMENT, type ClassYear, type MeasurementKey } from "@/lib/players/config";
import { PAGE_SIZE, type PlayerFilters, type SortKey } from "@/lib/players/filters";
import { searchTermRegexes } from "@/lib/players/search";
import type { Sport } from "@/lib/sport";
import { Player } from "@/models/Player";

// ---- Types returned to pages and API routes (plain, serializable) -------------------

export type PlayerSchool = {
  name: string;
  abbr: string;
  primaryColor: string;
  secondaryColor: string;
};

export type PlayerListItem = {
  id: string;
  sport: Sport;
  firstName: string;
  lastName: string;
  position: string;
  school: PlayerSchool;
  classYear: ClassYear;
  grade: number | null;
  projectedRound: number | null;
  heightIn: number | null;
  weightLb: number | null;
  /** The sport's extra list column: 40 time (NFL) or wingspan (NBA). */
  listMeasure: number | null;
};

export type PlayerListResult = {
  items: PlayerListItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type PlayerSeason = { year: number; team: string; stats: Record<string, number> };

export type PlayerDetail = Omit<PlayerListItem, "listMeasure"> & {
  age: number | null;
  hometown: string | null;
  draftYear: number;
  measurements: Partial<Record<MeasurementKey, number>>;
  /** Newest season first. */
  seasons: PlayerSeason[];
};

export type PlayerSearchResult = Pick<
  PlayerListItem,
  "id" | "sport" | "firstName" | "lastName" | "position" | "grade"
> & { schoolAbbr: string };

// ---- Query building ------------------------------------------------------------------

function sortField(sort: SortKey, sport: Sport): string[] {
  switch (sort) {
    case "grade":
      return ["grade"];
    case "name":
      return ["lastName", "firstName"];
    case "position":
      return ["position"];
    case "school":
      return ["school.name"];
    case "class":
      return ["classYear"];
    case "height":
      return ["measurements.heightIn"];
    case "weight":
      return ["measurements.weightLb"];
    case "measure":
      return [`measurements.${LIST_MEASUREMENT[sport]}`];
    case "round":
      return ["projectedRound"];
  }
}

export function buildMatch(
  filters: Pick<PlayerFilters, "sport" | "q" | "position" | "classYear" | "round" | "minGrade">,
) {
  const match: Record<string, unknown> = { sport: filters.sport };
  const terms = filters.q ? searchTermRegexes(filters.q) : [];
  if (terms.length) match.searchTokens = { $all: terms };
  if (filters.position) match.position = filters.position;
  if (filters.classYear) match.classYear = filters.classYear;
  if (filters.round) match.projectedRound = filters.round;
  if (filters.minGrade) match.grade = { $gte: filters.minGrade };
  return match;
}

const LIST_PROJECTION = {
  sport: 1,
  firstName: 1,
  lastName: 1,
  position: 1,
  school: 1,
  classYear: 1,
  grade: 1,
  projectedRound: 1,
  "measurements.heightIn": 1,
  "measurements.weightLb": 1,
  "measurements.forty": 1,
  "measurements.wingspanIn": 1,
} as const;

type ListRow = {
  _id: unknown;
  sport: Sport;
  firstName: string;
  lastName: string;
  position: string;
  school: PlayerSchool;
  classYear: ClassYear;
  grade?: number | null;
  projectedRound?: number | null;
  measurements?: Partial<Record<MeasurementKey, number>>;
};

function toListItem(row: ListRow): PlayerListItem {
  const m = row.measurements ?? {};
  return {
    id: String(row._id),
    sport: row.sport,
    firstName: row.firstName,
    lastName: row.lastName,
    position: row.position,
    school: {
      name: row.school.name,
      abbr: row.school.abbr,
      primaryColor: row.school.primaryColor,
      secondaryColor: row.school.secondaryColor,
    },
    classYear: row.classYear,
    grade: row.grade ?? null,
    projectedRound: row.projectedRound ?? null,
    heightIn: m.heightIn ?? null,
    weightLb: m.weightLb ?? null,
    listMeasure: m[LIST_MEASUREMENT[row.sport]] ?? null,
  };
}

/**
 * Filtered, sorted, paginated player list. Players missing the sort value (e.g. no 40
 * time, or projected undrafted) always sort last, in either direction. Ties break on _id
 * so pages never overlap or skip players.
 */
export async function listPlayers(
  filters: PlayerFilters,
  pageSize: number = PAGE_SIZE,
): Promise<PlayerListResult> {
  await connectDB();
  const match = buildMatch(filters);
  const total = await Player.countDocuments(match);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(filters.page, pageCount); // clamp stale page links

  const fields = sortField(filters.sort, filters.sport);
  const dir = filters.dir === "asc" ? 1 : -1;
  const primary = fields[0]!;

  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $addFields: {
        _missing: { $cond: [{ $eq: [{ $ifNull: [`$${primary}`, null] }, null] }, 1, 0] },
      },
    },
    { $sort: { _missing: 1, ...Object.fromEntries(fields.map((f) => [f, dir])), _id: 1 } },
    { $skip: (page - 1) * pageSize },
    { $limit: pageSize },
    { $project: LIST_PROJECTION },
  ];

  const rows = await Player.aggregate<ListRow>(pipeline);
  return { items: rows.map(toListItem), total, page, pageSize, pageCount };
}

export async function getPlayer(id: string): Promise<PlayerDetail | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const doc = await Player.findById(id).lean();
  if (!doc) return null;

  const base = toListItem(doc as unknown as ListRow);
  const { listMeasure: _unused, ...rest } = base;
  const seasons = (doc.seasons ?? [])
    .map((s) => ({
      year: s.year,
      team: s.team,
      // .lean() returns Map fields as plain objects.
      stats: { ...(s.stats as unknown as Record<string, number>) },
    }))
    .sort((a, b) => b.year - a.year);

  return {
    ...rest,
    age: doc.age ?? null,
    hometown: doc.hometown ?? null,
    draftYear: doc.draftYear,
    measurements: Object.fromEntries(
      Object.entries(doc.measurements ?? {}).filter(([, v]) => typeof v === "number"),
    ) as Partial<Record<MeasurementKey, number>>,
    seasons,
  };
}

/** Quick search for the command palette (both sports) and pickers (optionally one sport). */
export async function searchPlayers(
  query: string,
  limit = 8,
  sport?: Sport,
): Promise<PlayerSearchResult[]> {
  const terms = searchTermRegexes(query);
  if (!terms.length) return [];
  await connectDB();
  const rows = await Player.find({ searchTokens: { $all: terms }, ...(sport ? { sport } : {}) })
    .select("sport firstName lastName position grade school.abbr")
    .sort({ grade: -1, _id: 1 })
    .limit(limit)
    .lean();
  return rows.map((r) => ({
    id: String(r._id),
    sport: r.sport as Sport,
    firstName: r.firstName,
    lastName: r.lastName,
    position: r.position,
    grade: r.grade ?? null,
    schoolAbbr: r.school.abbr,
  }));
}
