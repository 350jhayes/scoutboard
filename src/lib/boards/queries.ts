import { Types, isValidObjectId } from "mongoose";
import { canViewBoards, canViewWatchlist, watchlistVisibilityFilter } from "@/lib/boards/access";
import type { BoardQuery } from "@/lib/boards/schemas";
import { playerIds, type BoardRow } from "@/lib/boards/rows";
import { connectDB } from "@/lib/db/connect";
import { escapeRegex } from "@/lib/players/search";
import { REPORT_STATUSES, type ReportStatus } from "@/lib/reports/status";
import { visibilityFilter, type Viewer } from "@/lib/reports/visibility";
import type { Sport } from "@/lib/sport";
import { Board, toBoardRow } from "@/models/Board";
import { Player } from "@/models/Player";
import { Report } from "@/models/Report";
import { User } from "@/models/User";
import { Watchlist } from "@/models/Watchlist";

/**
 * Read side of boards and watchlists, shared by pages and API routes. Every function
 * takes the viewer and applies lib/boards/access. Returns plain, serializable objects.
 */

// ---- Types ---------------------------------------------------------------------------

export type BoardPlayer = {
  id: string;
  sport: Sport;
  firstName: string;
  lastName: string;
  position: string;
  schoolAbbr: string;
  grade: number | null;
  approvedReports: number;
  /** Position in the sport's consensus grade order (1 = highest grade). */
  consensusRank: number | null;
};

export type BoardSummary = {
  id: string;
  name: string;
  description: string;
  sport: Sport;
  ownerId: string;
  ownerName: string;
  updatedByName: string;
  updatedAt: string;
  playerCount: number;
  tierCount: number;
  /** The first few players, for cards and the palette. */
  top: { id: string; name: string; position: string; grade: number | null }[];
};

export type BoardDetail = Omit<BoardSummary, "top"> & {
  version: number;
  rows: BoardRow[];
  /** Player rows' details by id. Rows whose player no longer exists are dropped. */
  players: Record<string, BoardPlayer>;
};

export type WatchlistSummary = {
  id: string;
  name: string;
  shared: boolean;
  isDefault: boolean;
  ownerId: string;
  ownerName: string;
  playerCount: number;
  updatedAt: string;
};

export type WatchlistPlayer = Omit<BoardPlayer, "consensusRank"> & {
  projectedRound: number | null;
  addedAt: string;
  /** The newest report on the player the viewer is allowed to see. */
  latestReport: { id: string; status: ReportStatus; updatedAt: string } | null;
};

export type WatchlistDetail = WatchlistSummary & { players: WatchlistPlayer[] };

export type WatchMembership = {
  id: string;
  name: string;
  isDefault: boolean;
  shared: boolean;
  contains: boolean;
};

// ---- Shared helpers ------------------------------------------------------------------

const TOP_PLAYERS = 3;

async function userNames(ids: unknown[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.map(String))];
  if (!unique.length) return new Map();
  const users = await User.find({ _id: { $in: unique } })
    .select("name")
    .lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}

/** 1-based rank of each graded player in the sport, highest grade first. */
async function consensusRanks(sport: Sport): Promise<Map<string, number>> {
  const ranked = await Player.find({ sport, grade: { $ne: null } })
    .sort({ grade: -1, _id: 1 })
    .select("_id")
    .lean();
  return new Map(ranked.map((p, i) => [String(p._id), i + 1]));
}

async function approvedReportCounts(ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await Report.aggregate<{ _id: Types.ObjectId; count: number }>([
    {
      $match: {
        player: { $in: ids.map((id) => new Types.ObjectId(id)) },
        status: REPORT_STATUSES.APPROVED,
      },
    },
    { $group: { _id: "$player", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

type PlayerLean = {
  _id: Types.ObjectId;
  sport: string;
  firstName: string;
  lastName: string;
  position: string;
  school: { abbr: string };
  grade?: number | null;
  projectedRound?: number | null;
};

async function loadPlayers(ids: string[]): Promise<Map<string, PlayerLean>> {
  if (!ids.length) return new Map();
  const rows = (await Player.find({ _id: { $in: ids } })
    .select("sport firstName lastName position school.abbr grade projectedRound")
    .lean()) as unknown as PlayerLean[];
  return new Map(rows.map((p) => [String(p._id), p]));
}

function basePlayer(p: PlayerLean, approved: Map<string, number>) {
  const id = String(p._id);
  return {
    id,
    sport: p.sport as Sport,
    firstName: p.firstName,
    lastName: p.lastName,
    position: p.position,
    schoolAbbr: p.school.abbr,
    grade: p.grade ?? null,
    approvedReports: approved.get(id) ?? 0,
  };
}

// ---- Boards --------------------------------------------------------------------------

type BoardLean = {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  sport: string;
  owner: Types.ObjectId;
  updatedBy: Types.ObjectId;
  updatedAt: Date;
  rows: { kind: string; player?: Types.ObjectId; tierId?: string; label?: string }[];
  version?: number;
};

function summaryFields(board: BoardLean, rows: BoardRow[], names: Map<string, string>) {
  return {
    id: String(board._id),
    name: board.name,
    description: board.description ?? "",
    sport: board.sport as Sport,
    ownerId: String(board.owner),
    ownerName: names.get(String(board.owner)) ?? "Former staff",
    updatedByName: names.get(String(board.updatedBy)) ?? "Former staff",
    updatedAt: board.updatedAt.toISOString(),
    playerCount: rows.filter((r) => r.kind === "player").length,
    tierCount: rows.filter((r) => r.kind === "tier").length,
  };
}

/** Boards newest-first, optionally one sport and/or a name search. */
export async function listBoards(viewer: Viewer, query: BoardQuery = {}): Promise<BoardSummary[]> {
  if (!canViewBoards(viewer)) return [];
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (query.sport) filter.sport = query.sport;
  if (query.q) filter.name = new RegExp(escapeRegex(query.q), "i");

  const boards = (await Board.find(filter)
    .sort({ updatedAt: -1, _id: 1 })
    .limit(query.limit ?? 50)
    .lean()) as unknown as BoardLean[];

  const rowsById = new Map(boards.map((b) => [String(b._id), b.rows.map(toBoardRow)]));
  const topIds = [...rowsById.values()].flatMap((rows) => playerIds(rows).slice(0, TOP_PLAYERS));
  const [names, players] = await Promise.all([
    userNames(boards.flatMap((b) => [b.owner, b.updatedBy])),
    loadPlayers(topIds),
  ]);

  return boards.map((board) => {
    const rows = rowsById.get(String(board._id))!;
    return {
      ...summaryFields(board, rows, names),
      top: playerIds(rows)
        .slice(0, TOP_PLAYERS)
        .flatMap((id) => {
          const p = players.get(id);
          return p
            ? [
                {
                  id,
                  name: `${p.firstName} ${p.lastName}`,
                  position: p.position,
                  grade: p.grade ?? null,
                },
              ]
            : [];
        }),
    };
  });
}

export async function getBoard(viewer: Viewer, id: string): Promise<BoardDetail | null> {
  if (!canViewBoards(viewer) || !isValidObjectId(id)) return null;
  await connectDB();
  const board = (await Board.findById(id).lean()) as unknown as BoardLean | null;
  if (!board) return null;

  const stored = board.rows.map(toBoardRow);
  const ids = playerIds(stored);
  const [names, players, approved, ranks] = await Promise.all([
    userNames([board.owner, board.updatedBy]),
    loadPlayers(ids),
    approvedReportCounts(ids),
    consensusRanks(board.sport as Sport),
  ]);
  const rows = stored.filter((r) => r.kind === "tier" || players.has(r.playerId));

  return {
    ...summaryFields(board, rows, names),
    version: board.version ?? 0,
    rows,
    players: Object.fromEntries(
      [...players.values()].map((p) => {
        const base = basePlayer(p, approved);
        return [base.id, { ...base, consensusRank: ranks.get(base.id) ?? null }];
      }),
    ),
  };
}

// ---- Watchlists ----------------------------------------------------------------------

type WatchlistLean = {
  _id: Types.ObjectId;
  name: string;
  owner: Types.ObjectId;
  shared?: boolean;
  isDefault?: boolean;
  players: { player: Types.ObjectId; addedAt: Date }[];
  updatedAt: Date;
};

function toSummary(list: WatchlistLean, names: Map<string, string>): WatchlistSummary {
  return {
    id: String(list._id),
    name: list.name,
    shared: Boolean(list.shared),
    isDefault: Boolean(list.isDefault),
    ownerId: String(list.owner),
    ownerName: names.get(String(list.owner)) ?? "Former staff",
    playerCount: list.players.length,
    updatedAt: list.updatedAt.toISOString(),
  };
}

/** The viewer's own watchlists (default first) and other people's shared ones. */
export async function listWatchlists(
  viewer: Viewer,
): Promise<{ mine: WatchlistSummary[]; shared: WatchlistSummary[] }> {
  await connectDB();
  const owner = new Types.ObjectId(viewer.id);
  const lists = (await Watchlist.find(watchlistVisibilityFilter(viewer, owner))
    .sort({ isDefault: -1, updatedAt: -1, _id: 1 })
    .lean()) as unknown as WatchlistLean[];
  const names = await userNames(lists.map((l) => l.owner));
  const summaries = lists
    .filter((l) =>
      canViewWatchlist(viewer, { ownerId: String(l.owner), shared: Boolean(l.shared) }),
    )
    .map((l) => toSummary(l, names));
  return {
    mine: summaries.filter((s) => s.ownerId === viewer.id),
    shared: summaries.filter((s) => s.ownerId !== viewer.id),
  };
}

/** Latest report per player that the viewer may see (drafts only if they wrote them). */
async function latestVisibleReports(viewer: Viewer, ids: string[]) {
  if (!ids.length) return new Map<string, WatchlistPlayer["latestReport"]>();
  const rows = await Report.aggregate<{
    _id: Types.ObjectId;
    reportId: Types.ObjectId;
    status: ReportStatus;
    updatedAt: Date;
  }>([
    {
      $match: {
        player: { $in: ids.map((id) => new Types.ObjectId(id)) },
        ...visibilityFilter(viewer, new Types.ObjectId(viewer.id)),
      },
    },
    { $sort: { updatedAt: -1, _id: 1 } },
    {
      $group: {
        _id: "$player",
        reportId: { $first: "$_id" },
        status: { $first: "$status" },
        updatedAt: { $first: "$updatedAt" },
      },
    },
  ]);
  return new Map(
    rows.map((r) => [
      String(r._id),
      { id: String(r.reportId), status: r.status, updatedAt: r.updatedAt.toISOString() },
    ]),
  );
}

export async function getWatchlist(viewer: Viewer, id: string): Promise<WatchlistDetail | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const list = (await Watchlist.findById(id).lean()) as unknown as WatchlistLean | null;
  if (
    !list ||
    !canViewWatchlist(viewer, { ownerId: String(list.owner), shared: Boolean(list.shared) })
  ) {
    return null;
  }
  const ids = list.players.map((e) => String(e.player));
  const [names, players, approved, latest] = await Promise.all([
    userNames([list.owner]),
    loadPlayers(ids),
    approvedReportCounts(ids),
    latestVisibleReports(viewer, ids),
  ]);

  return {
    ...toSummary(list, names),
    players: list.players.flatMap((entry) => {
      const p = players.get(String(entry.player));
      if (!p) return [];
      const base = basePlayer(p, approved);
      return [
        {
          ...base,
          projectedRound: p.projectedRound ?? null,
          addedAt: entry.addedAt.toISOString(),
          latestReport: latest.get(base.id) ?? null,
        },
      ];
    }),
  };
}

/** The viewer's own watchlists, each saying whether it contains the player. */
export async function getWatchMembership(
  viewer: Viewer,
  playerId: string,
): Promise<WatchMembership[]> {
  if (!isValidObjectId(playerId)) return [];
  await connectDB();
  const lists = await Watchlist.find({ owner: viewer.id })
    .sort({ isDefault: -1, updatedAt: -1, _id: 1 })
    .select("name isDefault shared players.player")
    .lean();
  return lists.map((l) => ({
    id: String(l._id),
    name: l.name,
    isDefault: Boolean(l.isDefault),
    shared: Boolean(l.shared),
    contains: l.players.some((e) => String(e.player) === playerId),
  }));
}
