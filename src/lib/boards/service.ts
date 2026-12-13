import { Types } from "mongoose";
import { ApiError } from "@/lib/api/errors";
import {
  canDeleteBoard,
  canEditBoards,
  canEditWatchlist,
  canViewWatchlist,
} from "@/lib/boards/access";
import { DEFAULT_WATCHLIST_NAME, WATCHLIST_LIMITS } from "@/lib/boards/config";
import { playerIds, rowIssues, type BoardRow } from "@/lib/boards/rows";
import type {
  CreateBoardInput,
  CreateWatchlistInput,
  SaveBoardRowsInput,
  UpdateBoardInput,
  UpdateWatchlistInput,
} from "@/lib/boards/schemas";
import { connectDB } from "@/lib/db/connect";
import type { Viewer } from "@/lib/reports/visibility";
import { SPORT_LABELS, type Sport } from "@/lib/sport";
import { Board, fromBoardRow } from "@/models/Board";
import { Player } from "@/models/Player";
import { Watchlist } from "@/models/Watchlist";

/**
 * Write side of boards and watchlists. Called only from API routes, after withApi has
 * authenticated the user and checked the route's permission; the access rules here are
 * the second gate (e.g. only the owner deletes a board).
 */

type BoardDocument = InstanceType<typeof Board>;

function validationError(message: string, fieldErrors: Record<string, string[]> = {}) {
  return new ApiError("VALIDATION_ERROR", message, {
    details: { formErrors: Object.keys(fieldErrors).length ? [] : [message], fieldErrors },
  });
}

// ---- Boards --------------------------------------------------------------------------

async function loadBoard(id: string): Promise<BoardDocument> {
  await connectDB();
  const board = await Board.findById(id);
  if (!board) throw new ApiError("NOT_FOUND", "Board not found");
  return board;
}

function assertCanEdit(actor: Viewer): void {
  if (!canEditBoards(actor)) throw new ApiError("FORBIDDEN", "Your role can't edit boards");
}

function assertFresh(board: BoardDocument, version: number): void {
  if (board.version !== version) {
    throw new ApiError(
      "CONFLICT",
      "This board changed since you opened it. Reload to see the latest order.",
    );
  }
}

/** Every player must exist and play the board's sport. */
async function validatePlayers(rows: BoardRow[], sport: Sport): Promise<void> {
  const issues = rowIssues(rows);
  if (issues.length) throw validationError(issues[0]!, { rows: issues });

  const ids = playerIds(rows);
  if (!ids.length) return;
  const found = await Player.find({ _id: { $in: ids } })
    .select("sport")
    .lean();
  if (found.length !== ids.length) {
    throw validationError("Some players no longer exist", { rows: ["Unknown player"] });
  }
  if (found.some((p) => p.sport !== sport)) {
    const message = `Only ${SPORT_LABELS[sport]} players can go on this board`;
    throw validationError(message, { rows: [message] });
  }
}

export async function createBoard(actor: Viewer, input: CreateBoardInput): Promise<string> {
  assertCanEdit(actor);
  await connectDB();
  const board = await Board.create({
    ...input,
    owner: actor.id,
    updatedBy: actor.id,
    rows: [],
  });
  return String(board._id);
}

/** Replaces the whole order (players and tiers). Fails with 409 if the board moved on. */
export async function saveBoardRows(
  actor: Viewer,
  id: string,
  input: SaveBoardRowsInput,
): Promise<void> {
  assertCanEdit(actor);
  const board = await loadBoard(id);
  assertFresh(board, input.version);
  await validatePlayers(input.rows, board.sport as Sport);

  board.set({ rows: input.rows.map(fromBoardRow), updatedBy: new Types.ObjectId(actor.id) });
  await board.save(); // a concurrent save between the check and here → VersionError → 409
}

export async function updateBoard(
  actor: Viewer,
  id: string,
  input: UpdateBoardInput,
): Promise<void> {
  assertCanEdit(actor);
  const board = await loadBoard(id);
  assertFresh(board, input.version);
  board.set({
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    updatedBy: new Types.ObjectId(actor.id),
  });
  await board.save(); // bumps the version, so other open copies reload before saving
}

export async function deleteBoard(actor: Viewer, id: string): Promise<void> {
  const board = await loadBoard(id);
  if (!canDeleteBoard(actor, { ownerId: String(board.owner) })) {
    throw new ApiError("FORBIDDEN", "Only the board's owner or an admin can delete it");
  }
  await board.deleteOne();
}

// ---- Watchlists ----------------------------------------------------------------------

type WatchlistDocument = InstanceType<typeof Watchlist>;

/** The viewer's default list, created on first use. Safe to call concurrently. */
export async function ensureDefaultWatchlist(actor: Viewer): Promise<string> {
  await connectDB();
  const filter = { owner: new Types.ObjectId(actor.id), isDefault: true };
  try {
    const list = await Watchlist.findOneAndUpdate(
      filter,
      { $setOnInsert: { name: DEFAULT_WATCHLIST_NAME, shared: false, players: [] } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    return String(list!._id);
  } catch (error) {
    // Two first requests raced; the unique index let one insert win. Use that one.
    if ((error as { code?: number }).code !== 11000) throw error;
    const list = await Watchlist.findOne(filter).select("_id").lean();
    return String(list!._id);
  }
}

/** Loads a watchlist the actor owns. Others' private lists are 404; shared ones 403. */
async function loadOwnWatchlist(actor: Viewer, id: string): Promise<WatchlistDocument> {
  await connectDB();
  const list = await Watchlist.findById(id);
  const info = list ? { ownerId: String(list.owner), shared: list.shared } : null;
  if (!list || !info || !canViewWatchlist(actor, info)) {
    throw new ApiError("NOT_FOUND", "Watchlist not found");
  }
  if (!canEditWatchlist(actor, info)) {
    throw new ApiError("FORBIDDEN", "Only the owner can change this watchlist");
  }
  return list;
}

export async function createWatchlist(actor: Viewer, input: CreateWatchlistInput): Promise<string> {
  await connectDB();
  const owned = await Watchlist.countDocuments({ owner: actor.id });
  if (owned >= WATCHLIST_LIMITS.perUserMax) {
    throw validationError(`You can have at most ${WATCHLIST_LIMITS.perUserMax} watchlists`);
  }
  const list = await Watchlist.create({ ...input, owner: actor.id, isDefault: false });
  return String(list._id);
}

export async function updateWatchlist(
  actor: Viewer,
  id: string,
  input: UpdateWatchlistInput,
): Promise<void> {
  const list = await loadOwnWatchlist(actor, id);
  list.set(input);
  await list.save();
}

export async function deleteWatchlist(actor: Viewer, id: string): Promise<void> {
  const list = await loadOwnWatchlist(actor, id);
  if (list.isDefault) {
    throw new ApiError("CONFLICT", "Your default watchlist can't be deleted");
  }
  await list.deleteOne();
}

/** Adds a player. Adding one who's already on the list is a no-op (idempotent). */
export async function addToWatchlist(actor: Viewer, id: string, playerId: string): Promise<void> {
  const list = await loadOwnWatchlist(actor, id);
  if (!(await Player.exists({ _id: playerId }))) {
    throw validationError("Player not found", { playerId: ["Player not found"] });
  }
  const player = new Types.ObjectId(playerId);
  // One atomic update: only if the player isn't there yet and the list has room.
  const result = await Watchlist.updateOne(
    {
      _id: list._id,
      "players.player": { $ne: player },
      [`players.${WATCHLIST_LIMITS.playersMax - 1}`]: { $exists: false },
    },
    { $push: { players: { player, addedAt: new Date() } } },
  );
  if (result.modifiedCount === 0) {
    const already = await Watchlist.exists({ _id: list._id, "players.player": player });
    if (!already) {
      throw validationError(`A watchlist holds at most ${WATCHLIST_LIMITS.playersMax} players`);
    }
  }
}

export async function removeFromWatchlist(
  actor: Viewer,
  id: string,
  playerId: string,
): Promise<void> {
  const list = await loadOwnWatchlist(actor, id);
  await Watchlist.updateOne(
    { _id: list._id },
    { $pull: { players: { player: new Types.ObjectId(playerId) } } },
  );
}
