import type { Types } from "mongoose";
import type { Role } from "@/lib/auth/roles";
import { DEFAULT_TIER_LABELS, DEFAULT_WATCHLIST_NAME } from "@/lib/boards/config";
import { connectDB } from "@/lib/db/connect";
import type { SeedPlayer } from "@/lib/seed/players";
import { clamp, createRandom, stableId, type Random } from "@/lib/seed/random";
import type { SeedUserKey } from "@/lib/seed/reports";
import { SPORTS, type Sport } from "@/lib/sport";
import { Board } from "@/models/Board";
import { Watchlist } from "@/models/Watchlist";

/**
 * Deterministic synthetic big boards (4) and watchlists. Pure generation (owners are user
 * keys, resolved at insert time), so tests can predict the data. Boards follow the
 * consensus grades loosely: each owner has opinions, so ranks differ from consensus by a
 * few spots, which is what the board's "vs consensus" column shows.
 */

export const BOARD_SEED = 5050;
const DAY = 86_400_000;

type StoredRow =
  { kind: "player"; player: Types.ObjectId } | { kind: "tier"; tierId: string; label: string };

export type SeedBoard = {
  _id: Types.ObjectId;
  name: string;
  description: string;
  sport: Sport;
  owner: SeedUserKey;
  rows: StoredRow[];
  updatedAt: Date;
};

export type SeedWatchlist = {
  _id: Types.ObjectId;
  name: string;
  owner: SeedUserKey;
  shared: boolean;
  isDefault: boolean;
  players: { player: Types.ObjectId; addedAt: Date }[];
  updatedAt: Date;
};

type BoardPlan = {
  key: string;
  name: string;
  description: string;
  sport: Sport;
  owner: SeedUserKey;
  size: number;
  /** How strongly the owner disagrees with consensus (grade noise, sd). */
  opinion: number;
  positions?: string[];
  /** Grade cut-offs for tiers, highest first. */
  cuts: number[];
};

const BOARD_PLANS: BoardPlan[] = [
  {
    key: "nfl-main",
    name: "2027 NFL Big Board",
    description: "The front office's consensus order for draft weekend.",
    sport: SPORTS.NFL,
    owner: "demoGm",
    size: 40,
    opinion: 0.35,
    cuts: [8.3, 7.5, 6.8, 6.0],
  },
  {
    key: "nfl-model",
    name: "Analytics Model · NFL",
    description: "Production and athletic-testing model, adjusted for competition.",
    sport: SPORTS.NFL,
    owner: "demoAnalyst",
    size: 30,
    opinion: 0.6,
    cuts: [8.0, 7.0],
  },
  {
    key: "nba-main",
    name: "2027 NBA Big Board",
    description: "Lottery through second round, ranked by long-term upside.",
    sport: SPORTS.NBA,
    owner: "demoGm",
    size: 30,
    opinion: 0.35,
    cuts: [8.3, 7.4, 6.5],
  },
  {
    key: "nba-wings",
    name: "Guards & Wings",
    description: "Perimeter creators and two-way wings only.",
    sport: SPORTS.NBA,
    owner: "demoAnalyst",
    size: 20,
    opinion: 0.5,
    positions: ["PG", "SG", "SF"],
    cuts: [7.8, 6.8],
  },
];

function buildRows(
  plan: BoardPlan,
  players: readonly SeedPlayer[],
  gradeOf: (p: SeedPlayer) => number,
  rng: Random,
): StoredRow[] {
  const ranked = players
    .filter(
      (p) => p.sport === plan.sport && (!plan.positions || plan.positions.includes(p.position)),
    )
    .map((p) => ({ p, view: clamp(gradeOf(p) + rng.gaussian() * plan.opinion, 1, 10) }))
    .sort((a, b) => b.view - a.view)
    .slice(0, plan.size);

  const rows: StoredRow[] = [];
  let tier = -1;
  for (const { p, view } of ranked) {
    // The tier this player's grade (in the owner's view) falls into.
    let t = plan.cuts.findIndex((cut) => view >= cut);
    if (t < 0) t = plan.cuts.length;
    while (tier < t) {
      tier += 1;
      rows.push({
        kind: "tier",
        tierId: `${plan.key}-t${tier + 1}`,
        label: DEFAULT_TIER_LABELS[tier] ?? `Tier ${tier + 1}`,
      });
    }
    rows.push({ kind: "player", player: p._id });
  }
  // Drop a trailing empty tier (no players under it).
  while (rows.at(-1)?.kind === "tier") rows.pop();
  return rows;
}

type WatchPlan = {
  key: string;
  name: string;
  owner: SeedUserKey;
  shared: boolean;
  isDefault: boolean;
  pick: (players: readonly SeedPlayer[], rng: Random) => SeedPlayer[];
};

function sample<T>(items: readonly T[], count: number, rng: Random): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < count && pool.length) {
    out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
  }
  return out;
}

const topProspects = (players: readonly SeedPlayer[]) =>
  [...players].sort((a, b) => b.baselineGrade - a.baselineGrade).slice(0, 70);

const defaultList = (owner: SeedUserKey, count: number): WatchPlan => ({
  key: `default-${owner}`,
  name: DEFAULT_WATCHLIST_NAME,
  owner,
  shared: false,
  isDefault: true,
  pick: (players, rng) => sample(topProspects(players), count, rng),
});

const WATCH_PLANS: WatchPlan[] = [
  defaultList("demoScout", 7),
  defaultList("demoAnalyst", 6),
  defaultList("demoGm", 8),
  defaultList("demoAdmin", 5),
  defaultList("demoCoach", 6),
  {
    key: "qb-room",
    name: "QB Room 2027",
    owner: "demoScout",
    shared: true,
    isDefault: false,
    pick: (players) =>
      players.filter((p) => p.sport === SPORTS.NFL && p.position === "QB").slice(0, 8),
  },
  {
    key: "combine-risers",
    name: "Combine Risers",
    owner: "demoAnalyst",
    shared: true,
    isDefault: false,
    pick: (players, rng) =>
      sample(
        players.filter(
          (p) => p.sport === SPORTS.NFL && p.baselineGrade >= 5.5 && p.baselineGrade < 7.5,
        ),
        8,
        rng,
      ),
  },
  {
    key: "day-three",
    name: "Day 3 Sleepers",
    owner: "demoGm",
    shared: false,
    isDefault: false,
    pick: (players, rng) =>
      sample(
        players.filter((p) => p.sport === SPORTS.NFL && (p.projectedRound ?? 7) >= 4),
        6,
        rng,
      ),
  },
];

export type SeedBoardData = { boards: SeedBoard[]; watchlists: SeedWatchlist[] };

/** `gradeOf` defaults to the baseline grade; the seed passes the post-report grade. */
export function generateBoards(
  players: readonly SeedPlayer[],
  {
    seed = BOARD_SEED,
    now = new Date(),
    gradeOf = (p: SeedPlayer) => p.baselineGrade,
  }: { seed?: number; now?: Date; gradeOf?: (p: SeedPlayer) => number } = {},
): SeedBoardData {
  const rng = createRandom(seed);
  const boards = BOARD_PLANS.map((plan, i) => ({
    _id: stableId(`board:${plan.key}`),
    name: plan.name,
    description: plan.description,
    sport: plan.sport,
    owner: plan.owner,
    rows: buildRows(plan, players, gradeOf, rng),
    updatedAt: new Date(now.getTime() - (i + 1) * DAY - rng.int(0, 20) * 3_600_000),
  }));

  const watchlists = WATCH_PLANS.map((plan, i) => {
    const picked = plan.pick(players, rng);
    const updatedAt = new Date(now.getTime() - (i % 4) * DAY - rng.int(1, 20) * 3_600_000);
    return {
      _id: stableId(`watchlist:${plan.key}`),
      name: plan.name,
      owner: plan.owner,
      shared: plan.shared,
      isDefault: plan.isDefault,
      players: picked.map((p, j) => ({
        player: p._id,
        addedAt: new Date(updatedAt.getTime() - (picked.length - j) * DAY),
      })),
      updatedAt,
    };
  });

  return { boards, watchlists };
}

/** Replaces all boards and watchlists with the generated ones. */
export async function seedBoards(
  players: readonly SeedPlayer[],
  users: Record<SeedUserKey, { id: string; role: Role }>,
  gradeOf?: (p: SeedPlayer) => number,
): Promise<{ boards: number; watchlists: number }> {
  await connectDB();
  await Promise.all([Board.syncIndexes(), Watchlist.syncIndexes()]);
  const data = generateBoards(players, { gradeOf });
  const uid = (key: SeedUserKey) => users[key].id;

  const boardDocs = data.boards.map((b) => ({
    ...b,
    owner: uid(b.owner),
    updatedBy: uid(b.owner),
    createdAt: new Date(b.updatedAt.getTime() - 14 * DAY),
    version: 0,
  }));
  const watchlistDocs = data.watchlists.map((w) => ({
    ...w,
    owner: uid(w.owner),
    createdAt: new Date(w.updatedAt.getTime() - 30 * DAY),
  }));

  // Validate with the real schemas (limits, tier rules) before writing.
  const boardModels = boardDocs.map((d) => new Board(d));
  const watchModels = watchlistDocs.map((d) => new Watchlist(d));
  await Promise.all([...boardModels, ...watchModels].map((m) => m.validate()));

  await Promise.all([Board.collection.deleteMany({}), Watchlist.collection.deleteMany({})]);
  // Insert the cast documents (ObjectIds, defaults) with our own timestamps kept.
  await Board.collection.insertMany(boardModels.map((m) => m.toObject({ depopulate: true })));
  await Watchlist.collection.insertMany(watchModels.map((m) => m.toObject({ depopulate: true })));
  return { boards: boardDocs.length, watchlists: watchlistDocs.length };
}
