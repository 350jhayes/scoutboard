import { Types, isValidObjectId, type PipelineStage } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { KEY_MEASUREMENTS, type ClassYear, type MeasurementKey } from "@/lib/players/config";
import type { PlayerSchool } from "@/lib/players/queries";
import { searchTermRegexes } from "@/lib/players/search";
import { skillsFor } from "@/lib/reports/config";
import { REPORT_PAGE_SIZE, type ReportFilters } from "@/lib/reports/filters";
import type { SkillGrade } from "@/lib/reports/grades";
import { describeChanges, type ReportSnapshot } from "@/lib/reports/history";
import { REPORT_STATUSES, type ReportAction, type ReportStatus } from "@/lib/reports/status";
import {
  canViewReport,
  visibilityFilter,
  visibleStatuses,
  type Viewer,
} from "@/lib/reports/visibility";
import type { AuditAction } from "@/lib/audit/actions";
import type { Sport } from "@/lib/sport";
import { AuditLog } from "@/models/AuditLog";
import { Player } from "@/models/Player";
import { Report } from "@/models/Report";
import { ReportRevision } from "@/models/ReportRevision";
import { User } from "@/models/User";

/**
 * Read side of reports, shared by pages (server components) and API routes. Every query
 * takes the viewer and applies lib/reports/visibility, so no caller can forget to.
 * Returns plain, serializable objects (ISO date strings, string ids).
 */

// ---- Types ---------------------------------------------------------------------------

export type ReportListItem = {
  id: string;
  playerId: string;
  playerName: string;
  sport: Sport;
  position: string;
  status: ReportStatus;
  overall: number | null;
  authorId: string;
  authorName: string;
  updatedAt: string;
  submittedAt: string | null;
};

export type ReportListResult = {
  items: ReportListItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type ReportPlayerSummary = {
  id: string;
  name: string;
  sport: Sport;
  position: string;
  classYear: ClassYear;
  school: PlayerSchool;
  grade: number | null;
  keyMeasurements: Partial<Record<MeasurementKey, number>>;
};

export type ReportReview = {
  reviewerName: string;
  decision: ReportStatus;
  comment: string;
  decidedAt: string;
};

export type ReportDetail = {
  id: string;
  status: ReportStatus;
  version: number;
  sport: Sport;
  position: string;
  playerName: string;
  player: ReportPlayerSummary | null;
  authorId: string;
  authorName: string;
  skills: SkillGrade[];
  overall: number | null;
  strengths: string[];
  weaknesses: string[];
  summary: string;
  comparisonPlayer: ReportPlayerSummary | null;
  comparisonNote: string;
  review: ReportReview | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReportRevisionItem = {
  id: string;
  version: number;
  action: ReportAction;
  actorName: string;
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus;
  comment: string;
  overall: number | null;
  /** What changed since the previous revision (empty for the first). */
  changes: string[];
  createdAt: string;
};

export type PlayerHistoryItem = {
  id: string;
  action: AuditAction;
  actorName: string;
  reportId: string;
  toStatus: ReportStatus | null;
  comment: string;
  consensusBefore: number | null;
  consensusAfter: number | null;
  createdAt: string;
};

// ---- Helpers -------------------------------------------------------------------------

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

async function userNames(ids: readonly unknown[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const users = await User.find({ _id: { $in: unique } })
    .select("name")
    .lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}

type PlayerRow = {
  _id: unknown;
  sport: Sport;
  firstName: string;
  lastName: string;
  position: string;
  classYear: ClassYear;
  school: PlayerSchool;
  grade?: number | null;
  measurements?: Partial<Record<MeasurementKey, number>>;
};

function toPlayerSummary(p: PlayerRow): ReportPlayerSummary {
  const m = p.measurements ?? {};
  return {
    id: String(p._id),
    name: `${p.firstName} ${p.lastName}`,
    sport: p.sport,
    position: p.position,
    classYear: p.classYear,
    school: {
      name: p.school.name,
      abbr: p.school.abbr,
      primaryColor: p.school.primaryColor,
      secondaryColor: p.school.secondaryColor,
    },
    grade: p.grade ?? null,
    keyMeasurements: Object.fromEntries(
      KEY_MEASUREMENTS[p.sport].flatMap((k) => (typeof m[k] === "number" ? [[k, m[k]]] : [])),
    ),
  };
}

async function playerSummaries(ids: readonly unknown[]): Promise<Map<string, ReportPlayerSummary>> {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const rows = await Player.find({ _id: { $in: unique } })
    .select("sport firstName lastName position classYear school grade measurements")
    .lean<PlayerRow[]>();
  return new Map(rows.map((p) => [String(p._id), toPlayerSummary(p)]));
}

const SORT_FIELD: Record<ReportFilters["sort"], string> = {
  updated: "updatedAt",
  overall: "overall",
  player: "playerName",
};

function listMatch(viewer: Viewer, filters: ReportFilters): Record<string, unknown> {
  const me = new Types.ObjectId(viewer.id);
  const and: Record<string, unknown>[] = [visibilityFilter(viewer, me), { sport: filters.sport }];
  if (filters.view === "mine") and.push({ author: me });
  if (filters.view === "queue") {
    // Your review queue: pending reports you're allowed to review (not your own).
    and.push({ status: REPORT_STATUSES.PENDING, author: { $ne: me } });
  }
  if (filters.status) and.push({ status: filters.status });
  return { $and: and };
}

// ---- Queries -------------------------------------------------------------------------

type ListRow = {
  _id: unknown;
  player: unknown;
  playerName: string;
  sport: Sport;
  position: string;
  status: ReportStatus;
  overall: number | null;
  author: unknown;
  updatedAt: Date;
  submittedAt: Date | null;
};

/** Filtered, sorted, paginated reports the viewer can see. Empty values sort last. */
export async function listReports(
  viewer: Viewer,
  filters: ReportFilters,
  pageSize: number = REPORT_PAGE_SIZE,
): Promise<ReportListResult> {
  await connectDB();
  const match = listMatch(viewer, filters);
  const total = await Report.countDocuments(match);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(filters.page, pageCount);
  const field = SORT_FIELD[filters.sort];
  const dir = filters.dir === "asc" ? 1 : -1;

  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $addFields: {
        _missing: { $cond: [{ $eq: [{ $ifNull: [`$${field}`, null] }, null] }, 1, 0] },
      },
    },
    { $sort: { _missing: 1, [field]: dir, _id: 1 } },
    { $skip: (page - 1) * pageSize },
    { $limit: pageSize },
    {
      $project: {
        player: 1,
        playerName: 1,
        sport: 1,
        position: 1,
        status: 1,
        overall: 1,
        author: 1,
        updatedAt: 1,
        submittedAt: 1,
      },
    },
  ];
  const rows = await Report.aggregate<ListRow>(pipeline);
  const names = await userNames(rows.map((r) => r.author));

  return {
    items: rows.map((r) => ({
      id: String(r._id),
      playerId: String(r.player),
      playerName: r.playerName,
      sport: r.sport,
      position: r.position,
      status: r.status,
      overall: r.overall ?? null,
      authorId: String(r.author),
      authorName: names.get(String(r.author)) ?? "Former user",
      updatedAt: iso(r.updatedAt)!,
      submittedAt: iso(r.submittedAt),
    })),
    total,
    page,
    pageSize,
    pageCount,
  };
}

/** Pending reports waiting on this viewer, for the dashboard and the queue tab. */
export async function countReviewQueue(viewer: Viewer, sport?: Sport): Promise<number> {
  await connectDB();
  return Report.countDocuments({
    status: REPORT_STATUSES.PENDING,
    author: { $ne: viewer.id },
    ...(sport ? { sport } : {}),
  });
}

/** The viewer's own drafts and rejected reports (both sports), for the dashboard. */
export async function listMyOpenReports(viewer: Viewer, limit = 5): Promise<ReportListItem[]> {
  await connectDB();
  const rows = await Report.find({
    author: viewer.id,
    status: { $in: [REPORT_STATUSES.DRAFT, REPORT_STATUSES.REJECTED] },
  })
    .sort({ updatedAt: -1, _id: 1 })
    .limit(limit)
    .lean();
  return rows.map((r) => ({
    id: String(r._id),
    playerId: String(r.player),
    playerName: r.playerName,
    sport: r.sport,
    position: r.position,
    status: r.status,
    overall: r.overall ?? null,
    authorId: viewer.id,
    authorName: "",
    updatedAt: iso(r.updatedAt)!,
    submittedAt: iso(r.submittedAt),
  }));
}

/** A player's reports the viewer can see, newest first. */
export async function listPlayerReports(
  viewer: Viewer,
  playerId: string,
): Promise<ReportListItem[]> {
  if (!isValidObjectId(playerId)) return [];
  await connectDB();
  const rows = await Report.find({ $and: [{ player: playerId }, visibilityFilter(viewer)] })
    .sort({ updatedAt: -1, _id: 1 })
    .limit(50)
    .lean();
  const names = await userNames(rows.map((r) => r.author));
  return rows.map((r) => ({
    id: String(r._id),
    playerId,
    playerName: r.playerName,
    sport: r.sport,
    position: r.position,
    status: r.status,
    overall: r.overall ?? null,
    authorId: String(r.author),
    authorName: names.get(String(r.author)) ?? "Former user",
    updatedAt: iso(r.updatedAt)!,
    submittedAt: iso(r.submittedAt),
  }));
}

export type ReportSearchResult = Pick<
  ReportListItem,
  "id" | "playerName" | "position" | "sport" | "status" | "overall" | "authorName"
>;

/**
 * Reports on players matching the query (name or school, same prefix rules as player
 * search), for the command palette. Matches players through their indexed search tokens,
 * then the viewer's visible reports on them.
 */
export async function searchReports(
  viewer: Viewer,
  query: string,
  limit = 6,
): Promise<ReportSearchResult[]> {
  const terms = searchTermRegexes(query);
  if (!terms.length) return [];
  await connectDB();
  const players = await Player.find({ searchTokens: { $all: terms } })
    .select("_id")
    .limit(25)
    .lean();
  if (!players.length) return [];
  const rows = await Report.find({
    $and: [{ player: { $in: players.map((p) => p._id) } }, visibilityFilter(viewer)],
  })
    .select("playerName position sport status overall author")
    .sort({ updatedAt: -1, _id: 1 })
    .limit(limit)
    .lean();
  const names = await userNames(rows.map((r) => r.author));
  return rows.map((r) => ({
    id: String(r._id),
    playerName: r.playerName,
    position: r.position,
    sport: r.sport,
    status: r.status,
    overall: r.overall ?? null,
    authorName: names.get(String(r.author)) ?? "Former user",
  }));
}

/** One report, or null if it doesn't exist *or* the viewer can't see it (no leaking ids). */
export async function getReport(viewer: Viewer, id: string): Promise<ReportDetail | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const r = await Report.findById(id).lean();
  if (!r || !canViewReport(viewer, { authorId: String(r.author), status: r.status })) return null;

  const [names, players] = await Promise.all([
    userNames([r.author, r.review?.reviewer]),
    playerSummaries([r.player, r.comparisonPlayer]),
  ]);

  return {
    id: String(r._id),
    status: r.status,
    // versionKey (see models/Report.ts): managed by Mongoose, so not in the inferred type.
    version: (r as unknown as { version: number }).version,
    sport: r.sport,
    position: r.position,
    playerName: r.playerName,
    player: players.get(String(r.player)) ?? null,
    authorId: String(r.author),
    authorName: names.get(String(r.author)) ?? "Former user",
    skills: r.skills.map((s) => ({ key: s.key, grade: s.grade })),
    overall: r.overall ?? null,
    strengths: [...r.strengths],
    weaknesses: [...r.weaknesses],
    summary: r.summary,
    comparisonPlayer: r.comparisonPlayer ? (players.get(String(r.comparisonPlayer)) ?? null) : null,
    comparisonNote: r.comparisonNote,
    review: r.review
      ? {
          reviewerName: names.get(String(r.review.reviewer)) ?? "Former user",
          decision: (r.review.decision ?? REPORT_STATUSES.REJECTED) as ReportStatus,
          comment: r.review.comment,
          decidedAt: iso(r.review.decidedAt)!,
        }
      : null,
    submittedAt: iso(r.submittedAt),
    createdAt: iso(r.createdAt)!,
    updatedAt: iso(r.updatedAt)!,
  };
}

/** The compact player card used by report pages (header, form, comparison). */
export async function getReportPlayer(id: string): Promise<ReportPlayerSummary | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  return (await playerSummaries([id])).get(id) ?? null;
}

/** A report's revision timeline, oldest first, with what changed at each step. */
export async function getReportHistory(
  viewer: Viewer,
  id: string,
): Promise<ReportRevisionItem[] | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const report = await Report.findById(id).select("author status sport position").lean();
  if (
    !report ||
    !canViewReport(viewer, { authorId: String(report.author), status: report.status })
  ) {
    return null;
  }
  const rows = await ReportRevision.find({ report: id }).sort({ version: 1 }).lean();
  const names = await userNames(rows.map((r) => r.actor));
  const defs = skillsFor(report.sport, report.position);

  let previous: ReportSnapshot | null = null;
  return rows.map((rev) => {
    const snap: ReportSnapshot = {
      skills: (rev.snapshot?.skills ?? []).map((s) => ({ key: s.key ?? "", grade: s.grade ?? 0 })),
      overall: rev.snapshot?.overall ?? null,
      strengths: rev.snapshot?.strengths ?? [],
      weaknesses: rev.snapshot?.weaknesses ?? [],
      summary: rev.snapshot?.summary ?? "",
      comparisonPlayerId: rev.snapshot?.comparisonPlayer
        ? String(rev.snapshot.comparisonPlayer)
        : null,
      comparisonNote: rev.snapshot?.comparisonNote ?? "",
    };
    const changes = previous ? describeChanges(defs, previous, snap) : [];
    previous = snap;
    return {
      id: String(rev._id),
      version: rev.version,
      action: rev.action,
      actorName: names.get(String(rev.actor)) ?? "Former user",
      fromStatus: rev.fromStatus ?? null,
      toStatus: rev.toStatus,
      comment: rev.comment,
      overall: snap.overall,
      changes,
      createdAt: iso(rev.createdAt)!,
    };
  });
}

/**
 * Workflow events for a player's reports (the profile's History tab), newest first. An
 * entry is shown if the viewer made it or can see reports in the state it moved to.
 */
export async function getPlayerHistory(
  viewer: Viewer,
  playerId: string,
  limit = 50,
): Promise<PlayerHistoryItem[]> {
  if (!isValidObjectId(playerId)) return [];
  await connectDB();
  const rows = await AuditLog.find({
    player: playerId,
    $or: [{ actor: viewer.id }, { toStatus: { $in: visibleStatuses(viewer.role) } }],
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();
  const names = await userNames(rows.map((r) => r.actor));
  return rows.map((r) => ({
    id: String(r._id),
    action: r.action,
    actorName: names.get(String(r.actor)) ?? "Former user",
    reportId: String(r.target),
    toStatus: r.toStatus ?? null,
    comment: r.comment,
    consensusBefore: r.consensusBefore ?? null,
    consensusAfter: r.consensusAfter ?? null,
    createdAt: iso(r.createdAt)!,
  }));
}
